import React, { useState, useEffect, useCallback } from 'react';
import {
  Smartphone,
  Monitor,
  Laptop,
  Server,
  Battery,
  Wifi,
  Cpu,
  HardDrive,
  Maximize2,
  Minimize2,
  Sun,
  Bell,
  Vibrate,
  Share2,
  Clipboard,
  Copy,
  Check,
  Plus,
  Trash2,
  ExternalLink,
  Activity,
  Phone,
  MessageSquare,
  Mail,
  Terminal,
  ChevronDown,
  Send,
} from 'lucide-react';
import type {
  DeviceKind,
  InAppViewerTarget,
  ManagedDevice,
} from '../types';
import { AdminFleetPanel } from './AdminFleetPanel';

interface SystemControlPageProps {
  devices: ManagedDevice[];
  onAddDevice: (device: Omit<ManagedDevice, 'id' | 'createdAt'>) => void;
  onDeleteDevice: (id: string) => void;
  isAdmin: boolean;
  adminEmail: string;
  getAdminToken: () => Promise<string | null>;
  onAuditEvent?: (action: string, detail: string) => void;
  onOpenInApp?: (target: InAppViewerTarget) => void;
  onComposeEmail?: (recipient: string) => void;
}

interface NavigatorBattery {
  level: number;
  charging: boolean;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

interface ExtendedNavigator extends Navigator {
  deviceMemory?: number;
  connection?: {
    effectiveType?: string;
    downlink?: number;
  };
  getBattery?: () => Promise<NavigatorBattery>;
}

const AGENT_SCRIPT = `// Save as ctrl-agent.mjs and run: CTRL_TOKEN="your-secret" node ctrl-agent.mjs
import http from 'node:http';
import os from 'node:os';
import { execFile } from 'node:child_process';

const PORT = 8787;
const TOKEN = process.env.CTRL_TOKEN || 'change-me-now';

const ALLOWED_ORIGINS = '*';
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const auth = req.headers.authorization || '';
  if (auth !== \`Bearer \${TOKEN}\`) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      ok: true,
      hostname: os.hostname(),
      platform: os.platform(),
      uptimeSec: Math.round(os.uptime()),
      freeMemMB: Math.round(os.freemem() / 1024 / 1024),
      totalMemMB: Math.round(os.totalmem() / 1024 / 1024),
    }));
  }

  if (req.method === 'POST' && req.url === '/action') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const { action, target } = JSON.parse(body || '{}');
        if (action === 'system-info') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, cpus: os.cpus().length, arch: os.arch(), load: os.loadavg() }));
        }
        if (action === 'open-url' && typeof target === 'string' && /^https?:\\/\\//i.test(target)) {
          const opener = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
          const args = process.platform === 'win32' ? ['/c', 'start', '', target] : [target];
          execFile(opener, args);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, opened: target }));
        }
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Unsupported or disallowed action' }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(PORT, '127.0.0.1', () => console.log(\`CTRL local agent listening on http://127.0.0.1:\${PORT}\`));`;

function getDeviceIcon(kind: DeviceKind) {
  switch (kind) {
    case 'Mobile':
      return <Smartphone className="h-5 w-5" aria-hidden="true" />;
    case 'Laptop':
      return <Laptop className="h-5 w-5" aria-hidden="true" />;
    case 'Server':
      return <Server className="h-5 w-5" aria-hidden="true" />;
    default:
      return <Monitor className="h-5 w-5" aria-hidden="true" />;
  }
}

export const SystemControlPage: React.FC<SystemControlPageProps> = ({
  devices,
  onAddDevice,
  onDeleteDevice,
  isAdmin,
  adminEmail,
  getAdminToken,
  onAuditEvent,
  onOpenInApp,
  onComposeEmail,
}) => {
  // Real browser/device diagnostics
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [batteryText, setBatteryText] = useState<string>('Checking...');
  const [storageText, setStorageText] = useState<string>('Checking...');
  const [viewportText, setViewportText] = useState<string>(
    typeof window !== 'undefined'
      ? `${window.innerWidth}×${window.innerHeight}`
      : '—'
  );
  const [networkText, setNetworkText] = useState<string>('Standard');

  // Real browser controls
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSentinel, setWakeLockSentinel] =
    useState<WakeLockSentinel | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlFeedback, setControlFeedback] = useState<string>('');

  // Clipboard sync pad
  const [clipboardText, setClipboardText] = useState('');
  const [copiedClip, setCopiedClip] = useState(false);

  // Mobile/Quick action launcher
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emailAddress, setEmailAddress] = useState('');

  // Add Managed Device Form
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [devName, setDevName] = useState('');
  const [devKind, setDevKind] = useState<DeviceKind>('Desktop');
  const [devOs, setDevOs] = useState('Windows 11');
  const [devAgentUrl, setDevAgentUrl] = useState('');
  const [devPortalUrl, setDevPortalUrl] = useState('');
  const [devToken, setDevToken] = useState('');
  const [devNotes, setDevNotes] = useState('');
  const [devError, setDevError] = useState('');

  // Live agent ping & action responses per device id
  const [deviceLogs, setDeviceLogs] = useState<
    Record<string, { status: 'ok' | 'err' | 'loading'; message: string }>
  >({});
  const [customUrlTargets, setCustomUrlTargets] = useState<
    Record<string, string>
  >({});

  // Agent setup guide drawer
  const [showAgentGuide, setShowAgentGuide] = useState(false);
  const [copiedAgentScript, setCopiedAgentScript] = useState(false);

  const nav = navigator as ExtendedNavigator;
  const cpuCores = navigator.hardwareConcurrency || 'Unavailable';
  const memoryInfo = nav.deviceMemory ? `${nav.deviceMemory} GB` : 'Restricted by browser';
  const platformLabel = navigator.platform || 'Web Client';

  // Sync live online, resize, fullscreen, battery, storage, connection
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onResize = () =>
      setViewportText(`${window.innerWidth}×${window.innerHeight}`);
    const onFullscreen = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFullscreen);

    if (nav.connection) {
      const type = nav.connection.effectiveType?.toUpperCase() || 'NET';
      const down = nav.connection.downlink ? `${nav.connection.downlink} Mbps` : '';
      setNetworkText(down ? `${type} · ${down}` : type);
    } else {
      setNetworkText(navigator.onLine ? 'Connected' : 'Offline');
    }

    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          const usedMB = est.usage ? (est.usage / (1024 * 1024)).toFixed(1) : '0';
          const quotaGB = est.quota
            ? (est.quota / (1024 * 1024 * 1024)).toFixed(1)
            : '—';
          setStorageText(`${usedMB} MB / ${quotaGB} GB`);
        })
        .catch(() => setStorageText('Unavailable'));
    } else {
      setStorageText('Unavailable');
    }

    let batteryObj: NavigatorBattery | null = null;
    const updateBattery = () => {
      if (!batteryObj) return;
      const pct = Math.round(batteryObj.level * 100);
      setBatteryText(`${pct}%${batteryObj.charging ? ' · Charging' : ''}`);
    };

    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => {
          batteryObj = bat;
          updateBattery();
          bat.addEventListener('levelchange', updateBattery);
          bat.addEventListener('chargingchange', updateBattery);
        })
        .catch(() => setBatteryText('Unavailable'));
    } else {
      setBatteryText('Not exposed by browser');
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFullscreen);
      if (batteryObj) {
        batteryObj.removeEventListener('levelchange', updateBattery);
        batteryObj.removeEventListener('chargingchange', updateBattery);
      }
    };
  }, [nav]);

  const toggleWakeLock = useCallback(async () => {
    if (!nav.wakeLock) {
      setControlFeedback('Screen Wake Lock is not supported in this browser.');
      return;
    }
    try {
      if (wakeLockActive && wakeLockSentinel) {
        await wakeLockSentinel.release();
        setWakeLockSentinel(null);
        setWakeLockActive(false);
        setControlFeedback('Screen Wake Lock released.');
      } else {
        const sentinel = await nav.wakeLock.request('screen');
        sentinel.addEventListener('release', () => {
          setWakeLockActive(false);
          setWakeLockSentinel(null);
        });
        setWakeLockSentinel(sentinel);
        setWakeLockActive(true);
        setControlFeedback('Screen Wake Lock active — display will stay awake.');
      }
    } catch {
      setControlFeedback('Unable to acquire Wake Lock in current window state.');
    }
  }, [nav.wakeLock, wakeLockActive, wakeLockSentinel]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setControlFeedback('Entered fullscreen command mode.');
      } else {
        await document.exitFullscreen();
        setControlFeedback('Exited fullscreen mode.');
      }
    } catch {
      setControlFeedback('Fullscreen permission denied by browser or frame.');
    }
  };

  const triggerTestNotification = async () => {
    if (typeof Notification === 'undefined') {
      setControlFeedback('System notifications are unavailable in this browser.');
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'granted') {
        new Notification('CTRL System Control', {
          body: 'Notification channel verified on this device.',
        });
        setControlFeedback('System notification sent.');
      } else {
        setControlFeedback('Notification permission denied in browser settings.');
      }
    } catch {
      setControlFeedback('Could not dispatch notification in embedded view.');
    }
  };

  const triggerVibrate = () => {
    if (typeof navigator.vibrate === 'function') {
      const ok = navigator.vibrate([120, 60, 120]);
      setControlFeedback(
        ok
          ? 'Haptic vibration pulse sent to device.'
          : 'Vibration ignored (desktop or muted).'
      );
    } else {
      setControlFeedback('Vibration API is only available on mobile browsers.');
    }
  };

  const triggerShare = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'CTRL Command Hub',
          text: clipboardText.trim() || 'CTRL System Control Workspace',
          url: window.location.href,
        });
        setControlFeedback('Opened native OS share sheet.');
      } catch {
        setControlFeedback('Share dismissed.');
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setControlFeedback('Native share unsupported here — workspace link copied.');
      } catch {
        setControlFeedback('Web Share is unavailable on this desktop browser.');
      }
    }
  };

  const readFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setClipboardText(text);
      setControlFeedback('Pulled latest text from system clipboard.');
    } catch {
      setControlFeedback('Clipboard read permission denied or unsupported.');
    }
  };

  const writeToClipboard = async () => {
    if (!clipboardText.trim()) return;
    try {
      await navigator.clipboard.writeText(clipboardText);
      setCopiedClip(true);
      setControlFeedback('Copied text to system clipboard.');
      window.setTimeout(() => setCopiedClip(false), 1500);
    } catch {
      setControlFeedback('Clipboard write failed.');
    }
  };

  const handleAddDeviceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim()) {
      setDevError('Please enter a device name (e.g., My Android Phone or Office PC).');
      return;
    }
    onAddDevice({
      name: devName.trim(),
      kind: devKind,
      os: devOs.trim() || devKind,
      agentUrl: devAgentUrl.trim().replace(/\/+$/, ''),
      remotePortalUrl: devPortalUrl.trim(),
      authToken: devToken.trim(),
      notes: devNotes.trim(),
    });
    setDevName('');
    setDevKind('Desktop');
    setDevOs('Windows 11');
    setDevAgentUrl('');
    setDevPortalUrl('');
    setDevToken('');
    setDevNotes('');
    setDevError('');
    setShowAddDevice(false);
  };

  const pingDeviceAgent = async (device: ManagedDevice) => {
    if (!device.agentUrl) {
      setDeviceLogs((prev) => ({
        ...prev,
        [device.id]: {
          status: 'err',
          message: 'No Agent URL configured. Edit or add an endpoint like http://127.0.0.1:8787.',
        },
      }));
      return;
    }

    setDeviceLogs((prev) => ({
      ...prev,
      [device.id]: { status: 'loading', message: 'Contacting agent...' },
    }));

    const start = performance.now();
    try {
      const res = await fetch(`${device.agentUrl}/health`, {
        headers: device.authToken
          ? { Authorization: `Bearer ${device.authToken}` }
          : undefined,
      });
      const elapsed = Math.round(performance.now() - start);
      if (!res.ok) {
        setDeviceLogs((prev) => ({
          ...prev,
          [device.id]: {
            status: 'err',
            message: `HTTP ${res.status} (${elapsed}ms) — check Bearer token or endpoint.`,
          },
        }));
        return;
      }
      const data = (await res.json()) as {
        hostname?: string;
        platform?: string;
        freeMemMB?: number;
        totalMemMB?: number;
      };
      setDeviceLogs((prev) => ({
        ...prev,
        [device.id]: {
          status: 'ok',
          message: `Online (${elapsed}ms) · ${data.hostname || 'Host'} (${data.platform || device.os}) · Free RAM ${data.freeMemMB ?? '?'} / ${data.totalMemMB ?? '?'} MB`,
        },
      }));
    } catch {
      setDeviceLogs((prev) => ({
        ...prev,
        [device.id]: {
          status: 'err',
          message:
            'Unreachable from browser. Ensure ctrl-agent.mjs is running and reachable over LAN/Tailscale or HTTPS.',
        },
      }));
    }
  };

  const dispatchRemoteAction = async (
    device: ManagedDevice,
    action: 'system-info' | 'open-url',
    target?: string
  ) => {
    if (!device.agentUrl) return;
    if (action === 'open-url' && (!target || !/^https?:\/\//i.test(target))) {
      setDeviceLogs((prev) => ({
        ...prev,
        [device.id]: {
          status: 'err',
          message: 'Enter a valid http:// or https:// URL to open remotely.',
        },
      }));
      return;
    }

    setDeviceLogs((prev) => ({
      ...prev,
      [device.id]: { status: 'loading', message: `Sending ${action}...` },
    }));

    try {
      const res = await fetch(`${device.agentUrl}/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(device.authToken
            ? { Authorization: `Bearer ${device.authToken}` }
            : {}),
        },
        body: JSON.stringify({ action, target }),
      });
      const json = await res.json();
      setDeviceLogs((prev) => ({
        ...prev,
        [device.id]: {
          status: res.ok ? 'ok' : 'err',
          message: JSON.stringify(json),
        },
      }));
    } catch {
      setDeviceLogs((prev) => ({
        ...prev,
        [device.id]: {
          status: 'err',
          message: 'Failed to reach device agent endpoint.',
        },
      }));
    }
  };

  const copyAgentScript = async () => {
    try {
      await navigator.clipboard.writeText(AGENT_SCRIPT);
      setCopiedAgentScript(true);
      window.setTimeout(() => setCopiedAgentScript(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Device &amp; System Control
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Control this active mobile or computer session with live Web APIs,
            launch mobile actions, and connect your personal device fleet.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddDevice((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Device</span>
        </button>
      </div>

      {/* Admin Invite Links & Live Remote Device Enrollment (Only visible to verified Admin) */}
      {isAdmin && (
        <AdminFleetPanel
          adminEmail={adminEmail}
          getAdminToken={getAdminToken}
          onAuditEvent={onAuditEvent}
        />
      )}

      {/* Live Local Device Diagnostics */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Current Device Controls
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time browser telemetry &amp; hardware controls for this{' '}
              {window.innerWidth < 768 ? 'mobile' : 'computer'} session
            </p>
          </div>
          <span
            className={`text-xs font-medium ${
              online ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {online ? 'Network Online' : 'Network Offline'}
          </span>
        </div>

        {/* Real Hardware Readout Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Platform</span>
              <Monitor className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white truncate">
              {platformLabel}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>CPU Cores</span>
              <Cpu className="h-3.5 w-3.5 text-[#7B61FF]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white tabular-nums">
              {cpuCores} Threads
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Memory</span>
              <Activity className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white truncate tabular-nums">
              {memoryInfo}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Battery</span>
              <Battery className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white truncate tabular-nums">
              {batteryText}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Connection</span>
              <Wifi className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white truncate tabular-nums">
              {networkText}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Storage / View</span>
              <HardDrive className="h-3.5 w-3.5 text-[#7B61FF]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-xs font-semibold text-white truncate tabular-nums">
              {viewportText} · {storageText}
            </p>
          </div>
        </div>

        {/* Real Action Buttons */}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={toggleWakeLock}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              wakeLockActive
                ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'border-white/10 bg-[#07101F] text-slate-200 hover:border-[#00E5FF]/40'
            }`}
          >
            <Sun className="h-4 w-4" aria-hidden="true" />
            <span>
              {wakeLockActive ? 'Screen Awake: ON' : 'Keep Screen Awake'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#07101F] px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#00E5FF]/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}</span>
          </button>

          <button
            type="button"
            onClick={triggerTestNotification}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#07101F] px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#7B61FF]/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>Test Notification</span>
          </button>

          <button
            type="button"
            onClick={triggerVibrate}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#07101F] px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#00E5FF]/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Vibrate className="h-4 w-4" aria-hidden="true" />
            <span>Mobile Ping</span>
          </button>

          <button
            type="button"
            onClick={triggerShare}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#07101F] px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#00E5FF]/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share Control Link</span>
          </button>
        </div>

        {controlFeedback && (
          <p className="text-xs text-[#00E5FF] font-mono" role="status">
            {controlFeedback}
          </p>
        )}

        {/* Clipboard Bridge & Mobile Deep Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-white/8">
          {/* Live Clipboard Bridge */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="ctrl-clipboard-pad"
                className="text-sm font-semibold text-white flex items-center gap-2"
              >
                <Clipboard className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                <span>System Clipboard Bridge</span>
              </label>
              <button
                type="button"
                onClick={readFromClipboard}
                className="text-xs text-[#00E5FF] hover:underline cursor-pointer"
              >
                Pull from Clipboard
              </button>
            </div>
            <div className="flex gap-2">
              <input
                id="ctrl-clipboard-pad"
                type="text"
                value={clipboardText}
                onChange={(e) => setClipboardText(e.target.value)}
                placeholder="Paste or type text to copy to system clipboard..."
                className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />
              <button
                type="button"
                onClick={writeToClipboard}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3.5 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedClip ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedClip ? 'Copied' : 'Push Copy'}</span>
              </button>
            </div>
          </div>

          {/* Mobile & Communication Deep Links */}
          <div className="space-y-3">
            <p className="text-sm font-semibold text-white">
              Quick Call, SMS &amp; Email Dispatch
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex gap-1.5">
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="Phone number..."
                  aria-label="Phone number"
                  className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <a
                  href={phoneNumber.trim() ? `tel:${phoneNumber.trim()}` : undefined}
                  aria-disabled={!phoneNumber.trim()}
                  className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    phoneNumber.trim()
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'border-white/8 bg-[#07101F] text-slate-600 pointer-events-none'
                  }`}
                  title="Call number"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <a
                  href={phoneNumber.trim() ? `sms:${phoneNumber.trim()}` : undefined}
                  aria-disabled={!phoneNumber.trim()}
                  className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    phoneNumber.trim()
                      ? 'border-[#00E5FF]/35 bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25'
                      : 'border-white/8 bg-[#07101F] text-slate-600 pointer-events-none'
                  }`}
                  title="Send SMS"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="email"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  placeholder="Email address..."
                  aria-label="Email address"
                  className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#7B61FF]"
                />
                <button
                  type="button"
                  disabled={!emailAddress.trim()}
                  onClick={() => {
                    if (emailAddress.trim()) {
                      onComposeEmail?.(emailAddress.trim());
                    }
                  }}
                  className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    emailAddress.trim()
                      ? 'border-[#7B61FF]/40 bg-[#7B61FF]/15 text-[#7B61FF] hover:bg-[#7B61FF]/25 cursor-pointer'
                      : 'border-white/8 bg-[#07101F] text-slate-600 cursor-not-allowed'
                  }`}
                  title="Compose Email in CTRL"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Add Managed Device Form */}
      {showAddDevice && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/30">
          <h2 className="text-lg font-semibold text-white mb-4">
            Register Mobile, PC, or Server
          </h2>
          <form onSubmit={handleAddDeviceSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="dev-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Device Name
                </label>
                <input
                  id="dev-name"
                  type="text"
                  value={devName}
                  onChange={(e) => {
                    setDevName(e.target.value);
                    if (devError) setDevError('');
                  }}
                  placeholder="e.g. Main PC, Pixel Phone..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="dev-kind"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Device Type
                </label>
                <select
                  id="dev-kind"
                  value={devKind}
                  onChange={(e) => setDevKind(e.target.value as DeviceKind)}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  <option value="Desktop">Desktop</option>
                  <option value="Laptop">Laptop</option>
                  <option value="Mobile">Mobile</option>
                  <option value="Server">Server</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="dev-os"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Operating System
                </label>
                <input
                  id="dev-os"
                  type="text"
                  value={devOs}
                  onChange={(e) => setDevOs(e.target.value)}
                  placeholder="Windows 11, Android 15, Ubuntu..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="dev-portal"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Remote Web Portal URL (Optional)
                </label>
                <input
                  id="dev-portal"
                  type="url"
                  value={devPortalUrl}
                  onChange={(e) => setDevPortalUrl(e.target.value)}
                  placeholder="https://remotedesktop.google.com/..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="dev-agent"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Companion Agent URL (Optional)
                </label>
                <input
                  id="dev-agent"
                  type="url"
                  value={devAgentUrl}
                  onChange={(e) => setDevAgentUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8787"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="dev-token"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Agent Bearer Token (Optional)
                </label>
                <input
                  id="dev-token"
                  type="password"
                  value={devToken}
                  onChange={(e) => setDevToken(e.target.value)}
                  placeholder="Token for local agent..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="dev-notes"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Notes / Tailscale IP (Optional)
              </label>
              <input
                id="dev-notes"
                type="text"
                value={devNotes}
                onChange={(e) => setDevNotes(e.target.value)}
                placeholder="e.g. Tailscale 100.84.x.x · SSH port 22"
                className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />
            </div>

            {devError && (
              <p className="text-xs text-rose-400" role="alert">
                {devError}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowAddDevice(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Save Device
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Managed Device Fleet */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Connected Systems Fleet
            </h2>
            <p className="text-xs text-slate-400">
              Manage your phones, desktops, and servers. Connect a Remote Web
              Portal or your own local CTRL Agent endpoint.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {devices.length} registered
          </span>
        </div>

        {devices.length === 0 ? (
          <div className="ctrl-glass rounded-2xl p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-200">
              No external mobile or computer systems registered yet.
            </p>
            <p className="text-xs text-slate-400 max-w-lg mx-auto">
              Click &quot;Add Device&quot; to register your phone, Windows/Mac
              desktop, or Linux server with a Remote Desktop link or local CTRL
              Agent URL.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {devices.map((device) => {
              const log = deviceLogs[device.id];
              return (
                <article
                  key={device.id}
                  className="ctrl-glass rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/30 text-[#00E5FF]">
                        {getDeviceIcon(device.kind)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-white truncate">
                          {device.name}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          {device.kind} · {device.os}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteDevice(device.id)}
                      aria-label={`Remove ${device.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {device.notes && (
                    <p className="text-xs text-slate-300 font-mono">
                      {device.notes}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap gap-2">
                    {device.remotePortalUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInApp?.({
                            title: device.name,
                            url: device.remotePortalUrl!,
                            category: `${device.kind} Remote Portal`,
                            description: `OS: ${device.os}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B61FF]/20 border border-[#7B61FF]/40 px-3.5 py-2 text-xs font-medium text-white hover:bg-[#7B61FF]/30 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open Remote Screen</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => pingDeviceAgent(device)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3.5 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Check Live Status</span>
                    </button>

                    {device.agentUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          dispatchRemoteAction(device, 'system-info')
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#07101F] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Fetch CPU &amp; Load</span>
                      </button>
                    )}
                  </div>

                  {device.agentUrl && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="url"
                        value={customUrlTargets[device.id] || ''}
                        onChange={(e) =>
                          setCustomUrlTargets((prev) => ({
                            ...prev,
                            [device.id]: e.target.value,
                          }))
                        }
                        placeholder="Open URL on this device (https://...)"
                        aria-label={`Open URL remotely on ${device.name}`}
                        className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          dispatchRemoteAction(
                            device,
                            'open-url',
                            customUrlTargets[device.id]
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:border-[#00E5FF]/40 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        <span>Push URL</span>
                      </button>
                    </div>
                  )}

                  {log && (
                    <p
                      className={`rounded-xl border px-3 py-2 font-mono text-xs break-words ${
                        log.status === 'ok'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : log.status === 'err'
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                            : 'border-white/10 bg-[#07101F] text-slate-300'
                      }`}
                    >
                      {log.message}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Self-Hosted Companion Agent Guide */}
      <section className="ctrl-glass rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAgentGuide((prev) => !prev)}
          aria-expanded={showAgentGuide}
          className="flex w-full items-center justify-between gap-4 p-5 sm:p-6 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Terminal className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                How to Connect Your Own Authorized Workstation to CTRL
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Browsers cannot touch OS hardware directly for security. Run
                this lightweight Node.js companion on a machine you own to link it.
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${
              showAgentGuide ? 'rotate-180 text-[#00E5FF]' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAgentGuide && (
          <div className="border-t border-white/8 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Save this script on your Windows, Mac, or Linux workstation as{' '}
                <code className="text-[#00E5FF]">ctrl-agent.mjs</code>.
                <br />
                2. Run with a strong secret token, then add{' '}
                <code className="text-[#00E5FF]">http://127.0.0.1:8787</code> (or
                your Tailscale HTTPS URL) in &quot;Add Device&quot; above.
              </p>

              <button
                type="button"
                onClick={copyAgentScript}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3.5 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap shrink-0 self-start"
              >
                {copiedAgentScript ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {copiedAgentScript ? 'Copied Script' : 'Copy Agent Script'}
                </span>
              </button>
            </div>

            <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#040810] p-4 font-mono text-xs text-slate-300 leading-relaxed">
              {AGENT_SCRIPT}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
};

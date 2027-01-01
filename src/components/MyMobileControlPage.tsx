import React, { useState, useEffect, useCallback } from 'react';
import {
  Smartphone,
  Monitor,
  Laptop,
  Server,
  ShieldCheck,
  Lock,
  Unlock,
  Copy,
  Check,
  Share2,
  Trash2,
  RefreshCw,
  Volume2,
  Zap,
  Vibrate,
  MapPin,
  Bell,
  ExternalLink,
  Clipboard,
  AppWindow,
  Send,
  ShieldAlert,
  Link2,
  Search,
  Terminal,
  Download,
  MessageSquare,
  Power,
  WifiOff,
  X,
} from 'lucide-react';
import { apiFetch, getApiBaseUrl, readApiJson } from '../utils/api';
import { ConsentCheckbox } from './ConsentCheckbox';
import type {
  ConnectRequestRecord,
  DetectedDeviceMode,
  DeviceSecurityEvent,
  MembershipTier,
  MobileRemoteCommandType,
  PairedDeviceRecord,
  SyncedAppChannel,
} from '../types';

interface MyMobileControlPageProps {
  tier: MembershipTier;
  isGoogleSignedIn: boolean;
  deviceRefreshNonce: number;
  sessionKey?: string;
  currentMode?: DetectedDeviceMode;
  deviceSummary?: string;
  lastConnectResolved?: { requestId: string; status: string; deviceName?: string } | null;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onAuditEvent?: (action: string, detail: string) => void;
  onUpgradeClick?: () => void;
  onOpenChatSync?: (appFilter?: SyncedAppChannel | 'all') => void;
}

const OFFLINE_DEVICES_KEY = 'ctrl_cached_paired_devices';
const OFFLINE_CMD_QUEUE_KEY = 'ctrl_offline_cmd_queue';

interface QueuedDeviceCommand {
  id: string;
  deviceId: string;
  type: MobileRemoteCommandType;
  payload: string;
  title: string;
  createdAt: string;
}

function readCachedDevices(): PairedDeviceRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_DEVICES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readOfflineQueue(): QueuedDeviceCommand[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_CMD_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const MyMobileControlPage: React.FC<MyMobileControlPageProps> = ({
  tier,
  isGoogleSignedIn,
  deviceRefreshNonce,
  sessionKey = '',
  currentMode = 'desktop',
  deviceSummary = 'Web Browser',
  lastConnectResolved = null,
  getAuthHeaders,
  onAuditEvent,
  onUpgradeClick,
  onOpenChatSync,
}) => {
  const [devices, setDevices] = useState<PairedDeviceRecord[]>(readCachedDevices);
  const [securityEvents, setSecurityEvents] = useState<DeviceSecurityEvent[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isBrowserOnline, setIsBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] =
    useState<QueuedDeviceCommand[]>(readOfflineQueue);
  const [flushingQueue, setFlushingQueue] = useState(false);

  // Pairing Generator State
  const [pairLabel, setPairLabel] = useState('My Mobile Phone');
  const [pairMinutes, setPairMinutes] = useState(30);
  const [pairAgreementChecked, setPairAgreementChecked] = useState(false);
  const [creatingPair, setCreatingPair] = useState(false);
  const [latestPair, setLatestPair] = useState<{
    url: string;
    pin: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Direct Same-Account Connect Request (Confirm Popup, No Link)
  const [reqTargetMode, setReqTargetMode] = useState<'desktop' | 'mobile' | 'any'>(
    currentMode === 'mobile' ? 'desktop' : 'mobile'
  );
  const [reqAgreementChecked, setReqAgreementChecked] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [activeConnectReq, setActiveConnectReq] =
    useState<ConnectRequestRecord | null>(null);
  const [connectReqNotice, setConnectReqNotice] = useState('');

  // Per-device interaction states
  const [appSearch, setAppSearch] = useState<Record<string, string>>({});
  const [cmdType, setCmdType] = useState<
    Record<string, 'alert' | 'open-url' | 'clipboard-push' | 'launch-app'>
  >({});
  const [cmdInput, setCmdInput] = useState<Record<string, string>>({});
  const [cmdFeedback, setCmdFeedback] = useState<Record<string, string>>({});
  const [showSecurityLog, setShowSecurityLog] = useState(false);
  const [showDesktopAgent, setShowDesktopAgent] = useState(false);
  const [gpsModalDevice, setGpsModalDevice] = useState<PairedDeviceRecord | null>(
    null
  );

  const desktopAgentCode = `// CTRL 24/7 Background Desktop / Server Agent (Node.js 18+, Zero Dependencies)
// Run: CTRL_SERVER="${typeof window !== 'undefined' ? window.location.origin : 'https://your-ctrl-url'}" CTRL_PAIR_TOKEN="PASTE_TOKEN" CTRL_PAIR_PIN="123456" node ctrl-desktop-agent.mjs
import os from 'node:os';

const SERVER = (process.env.CTRL_SERVER || 'http://127.0.0.1:3000').replace(/\\/+$/, '');
const TOKEN = process.env.CTRL_PAIR_TOKEN || '';
const PIN = process.env.CTRL_PAIR_PIN || '';

if (!TOKEN || !PIN) {
  console.error('Set CTRL_PAIR_TOKEN and CTRL_PAIR_PIN from CTRL -> My Mobile Robot.');
  process.exit(1);
}

async function start() {
  const pairRes = await fetch(\`\${SERVER}/api/pair/complete\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: TOKEN,
      pin: PIN,
      consent: true,
      permissionConsent: true,
      userAgreementAccepted: true,
      deviceName: os.hostname(),
      ownerName: os.userInfo().username || 'Background Agent',
      kind: 'Server',
      platform: \`\${os.platform()} \${os.arch()}\`,
      cpuCores: \`\${os.cpus().length} Threads\`,
      memoryInfo: \`\${Math.round(os.totalmem() / 1073741824)} GB\`,
      viewport: 'Headless Daemon',
      battery: 'AC Power',
      networkInfo: 'Always-On Agent',
    }),
  });
  const data = await pairRes.json();
  if (!pairRes.ok || !data.deviceToken) {
    console.error('Pairing failed:', data.error || pairRes.status);
    process.exit(1);
  }
  console.log('CTRL Background Agent paired:', data.deviceName);
  setInterval(async () => {
    const hb = await fetch(\`\${SERVER}/api/device/heartbeat\`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: \`Bearer \${data.deviceToken}\`,
      },
      body: JSON.stringify({ battery: 'AC Power', networkInfo: 'Online 24/7' }),
    }).then((r) => r.json()).catch(() => null);
    if (hb?.commands?.length) {
      for (const cmd of hb.commands) {
        console.log(\`[CTRL Command] \${cmd.type}: \${cmd.payload}\`);
        await fetch(\`\${SERVER}/api/device/commands/\${cmd.id}/ack\`, {
          method: 'POST',
          headers: { Authorization: \`Bearer \${data.deviceToken}\` },
        }).catch(() => {});
      }
    }
  }, 15000);
}
start();
`;

  const maxSlots = tier === 'admin' ? 50 : tier === 'member' ? 10 : 2;

  const saveOfflineQueue = useCallback((next: QueuedDeviceCommand[]) => {
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(OFFLINE_CMD_QUEUE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const loadMyDevices = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsBrowserOnline(false);
      setLoading(false);
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/my-devices', { headers });
      const data = await readApiJson<{
        devices?: PairedDeviceRecord[];
        securityEvents?: DeviceSecurityEvent[];
      }>(res);
      if (res.ok && data.ok) {
        const nextDevices = data.devices || [];
        setDevices(nextDevices);
        try {
          window.localStorage.setItem(
            OFFLINE_DEVICES_KEY,
            JSON.stringify(nextDevices)
          );
        } catch {
          // Ignore storage quota errors
        }
        setSecurityEvents(data.securityEvents || []);
        setError('');
      } else {
        setError(data.error || 'Could not load your paired devices.');
      }
    } catch {
      const cached = readCachedDevices();
      if (cached.length > 0) {
        setDevices(cached);
        setError('');
      } else {
        setError(
          'Unable to reach CTRL server. Check your internet connection or Worker deployment.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  const flushOfflineQueue = useCallback(async () => {
    const queue = readOfflineQueue();
    if (queue.length === 0 || flushingQueue) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    setFlushingQueue(true);
    try {
      const headers = await getAuthHeaders();
      const remaining: QueuedDeviceCommand[] = [];
      let sentCount = 0;
      for (const item of queue) {
        try {
          const res = await apiFetch(
            `/api/my-devices/${encodeURIComponent(item.deviceId)}/command`,
            {
              method: 'POST',
              headers: {
                ...headers,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                type: item.type,
                title: item.title,
                payload: item.payload,
              }),
            }
          );
          if (res.ok) {
            sentCount += 1;
            setCmdFeedback((p) => ({
              ...p,
              [item.deviceId]: `Synced queued command: ${item.title}`,
            }));
          } else {
            remaining.push(item);
          }
        } catch {
          remaining.push(item);
        }
      }
      saveOfflineQueue(remaining);
      if (sentCount > 0) {
        onAuditEvent?.(
          'Synced offline device commands',
          `${sentCount} queued command(s) delivered`
        );
        void loadMyDevices();
      }
    } finally {
      setFlushingQueue(false);
    }
  }, [flushingQueue, getAuthHeaders, loadMyDevices, onAuditEvent, saveOfflineQueue]);

  useEffect(() => {
    const onOnline = () => {
      setIsBrowserOnline(true);
      void loadMyDevices();
      void flushOfflineQueue();
    };
    const onOffline = () => {
      setIsBrowserOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadMyDevices, flushOfflineQueue]);

  useEffect(() => {
    void loadMyDevices();
    void flushOfflineQueue();
  }, [loadMyDevices, flushOfflineQueue, deviceRefreshNonce]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void loadMyDevices();
      }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadMyDevices]);

  useEffect(() => {
    if (!lastConnectResolved || !activeConnectReq) return;
    if (lastConnectResolved.requestId !== activeConnectReq.id) return;
    if (lastConnectResolved.status === 'approved') {
      setConnectReqNotice(
        `Confirmed & connected: ${lastConnectResolved.deviceName || 'Device'} is now paired to your account.`
      );
      setActiveConnectReq(null);
      void loadMyDevices();
    } else if (lastConnectResolved.status === 'declined') {
      setConnectReqNotice('Connection request was declined on the other device.');
      setActiveConnectReq(null);
    }
  }, [lastConnectResolved, activeConnectReq, loadMyDevices]);

  const handleSendConnectRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqAgreementChecked) {
      setError('Please tick the Owner Authorization & User Agreement checkbox first.');
      return;
    }
    setSendingRequest(true);
    setError('');
    setConnectReqNotice('');
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/my-devices/connect-request', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requesterSessionId: sessionKey || `sess-${Date.now()}`,
          requesterDeviceLabel: deviceSummary,
          requesterMode: currentMode,
          targetMode: reqTargetMode,
          agreementAccepted: true,
        }),
      });
      const data = await readApiJson<{ request?: ConnectRequestRecord }>(res);
      if (!res.ok || !data.ok || !data.request) {
        setError(data.error || 'Could not send connection request.');
        return;
      }
      setActiveConnectReq(data.request);
      onAuditEvent?.(
        'Sent same-account connect popup request',
        `Target: ${reqTargetMode}`
      );
    } catch {
      setError('Unable to reach CTRL server. Check your internet connection.');
    } finally {
      setSendingRequest(false);
    }
  };

  const handleGeneratePairLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairAgreementChecked) {
      setError('Please tick the User Agreement & Owner Authorization checkbox first.');
      return;
    }
    setCreatingPair(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/my-devices/pair', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          label: pairLabel.trim() || 'My Mobile Phone',
          expiresInMinutes: pairMinutes,
          agreementAccepted: true,
        }),
      });
      const data = await readApiJson<{
        pairPath?: string;
        pairingPin?: string;
      }>(res);
      if (!res.ok || !data.ok || !data.pairPath || !data.pairingPin) {
        setError(data.error || 'Could not generate pairing link.');
        return;
      }
      const baseOrigin = getApiBaseUrl() || window.location.origin;
      const fullUrl = `${baseOrigin}${data.pairPath}`;
      setLatestPair({ url: fullUrl, pin: data.pairingPin });
      onAuditEvent?.('Generated personal mobile pairing PIN & link', pairLabel);
    } catch {
      setError('Unable to reach CTRL server. Check your internet connection or Worker deployment.');
    } finally {
      setCreatingPair(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // Ignore
    }
  };

  const handleSendCommand = async (
    deviceId: string,
    type: MobileRemoteCommandType,
    payload: string,
    title = 'CTRL Mobile Command'
  ) => {
    const enqueueOffline = () => {
      const queued: QueuedDeviceCommand = {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        deviceId,
        type,
        payload,
        title,
        createdAt: new Date().toISOString(),
      };
      const nextQueue = [...readOfflineQueue(), queued].slice(-50);
      saveOfflineQueue(nextQueue);
      setCmdFeedback((p) => ({
        ...p,
        [deviceId]: `Queued offline (${nextQueue.length}) — will send automatically when online.`,
      }));
      if (type !== 'launch-app') {
        setCmdInput((p) => ({ ...p, [deviceId]: '' }));
      }
      onAuditEvent?.(`Queued offline command (${type})`, title);
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOffline();
      return;
    }

    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch(
        `/api/my-devices/${encodeURIComponent(deviceId)}/command`,
        {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ type, title, payload }),
        }
      );
      const data = await readApiJson<Record<string, unknown>>(res);
      if (!res.ok || !data.ok) {
        setCmdFeedback((p) => ({
          ...p,
          [deviceId]: String(data.error || 'Command blocked or failed.'),
        }));
      } else {
        setCmdFeedback((p) => ({
          ...p,
          [deviceId]: `Dispatched ${type}: ${title}`,
        }));
        if (type !== 'launch-app') {
          setCmdInput((p) => ({ ...p, [deviceId]: '' }));
        }
        onAuditEvent?.(`Mobile robot command (${type})`, title);
        void loadMyDevices();
      }
    } catch {
      enqueueOffline();
    }
  };

  const handleToggleLock = async (device: PairedDeviceRecord) => {
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch(
        `/api/my-devices/${encodeURIComponent(device.id)}/lock`,
        {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ locked: !device.locked }),
        }
      );
      const data = await readApiJson<Record<string, unknown>>(res);
      if (res.ok && data.ok) {
        onAuditEvent?.(
          device.locked ? 'Unlocked device' : 'Locked device',
          device.deviceName
        );
        void loadMyDevices();
      }
    } catch {
      // Ignore
    }
  };

  const handleRevokeDevice = async (device: PairedDeviceRecord) => {
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch(
        `/api/my-devices/${encodeURIComponent(device.id)}`,
        {
          method: 'DELETE',
          headers,
        }
      );
      const data = await readApiJson<Record<string, unknown>>(res);
      if (res.ok && data.ok) {
        setError('');
        onAuditEvent?.('Disconnected paired device', device.deviceName);
        void loadMyDevices();
      } else {
        setError(String(data.error || 'Could not disconnect this device.'));
      }
    } catch {
      setError('Unable to reach CTRL server to disconnect device.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Anti-Hijack Security Banner */}
      <section className="ctrl-glass rounded-2xl p-5 border border-[#00E5FF]/25 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#00E5FF]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                My Mobile Robot &amp; Personal App Controller
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                Pair your own mobile phone with a 2FA PIN, sync its mobile apps
                to this dashboard, and launch apps, alarms, alerts, or GPS pings
                strictly inside your own isolated account.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs font-mono text-[#00E5FF] tabular-nums">
              Slots: {devices.length}/{maxSlots}
            </span>
            {offlineQueue.length > 0 && (
              <button
                type="button"
                disabled={!isBrowserOnline || flushingQueue}
                onClick={() => void flushOfflineQueue()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${flushingQueue ? 'animate-spin' : ''}`}
                />
                <span>
                  {flushingQueue
                    ? 'Syncing...'
                    : `Sync Queue (${offlineQueue.length})`}
                </span>
              </button>
            )}
            {onOpenChatSync && (
              <button
                type="button"
                onClick={() => onOpenChatSync('whatsapp')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>WhatsApp &amp; Chat Sync</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadMyDevices()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Sync</span>
            </button>
          </div>
        </div>

        {!isBrowserOnline && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-100">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              <strong>Offline Mode Active:</strong> Showing your saved connected
              devices. Any commands you tap now are queued offline (
              {offlineQueue.length}) and will send automatically when internet
              returns.
            </span>
          </div>
        )}

        {!isGoogleSignedIn && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            Tip: You are in a local session. Sign in with Google from the top
            menu so your paired mobile phones stay permanently bound across
            browsers.
          </p>
        )}

        {tier === 'local' && onUpgradeClick && (
          <div className="rounded-xl border border-[#7B61FF]/35 bg-[#7B61FF]/10 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <span className="text-slate-200">
              Local Free Tier includes your own Mobile Robot &amp; Command
              Center. Upgrade to Pro Membership for CTRL Mind AI, SSH/MQTT,
              Automation, and up to 10 devices.
            </span>
            <button
              type="button"
              onClick={onUpgradeClick}
              className="rounded-lg bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-3 py-1.5 font-semibold text-[#050B14] cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              View Membership
            </button>
          </div>
        )}
      </section>

      {error && (
        <p
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
          role="alert"
        >
          {error}
        </p>
      )}

      {/* Direct Same-Account Connect Request (Confirm Popup, No Link Needed) */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-emerald-500/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {currentMode === 'desktop' ? (
              <Laptop className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            ) : (
              <Smartphone className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            )}
            <div>
              <h3 className="text-base font-semibold text-white">
                Direct Connect (Same Account · Confirm Popup)
              </h3>
              <p className="text-xs text-slate-400">
                Open CTRL on your laptop/phone using this same account — no link
                to copy. A confirmation popup with a matching code will appear
                and only connect after you approve it.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-[11px] font-mono text-[#00E5FF] shrink-0 self-start sm:self-auto">
            This Device: {currentMode === 'desktop' ? 'Desktop Mode' : 'Mobile Mode'}
          </span>
        </div>

        <form
          onSubmit={(e) => void handleSendConnectRequest(e)}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-6">
            <label
              htmlFor="direct-connect-target"
              className="block text-xs text-slate-400 mb-1"
            >
              Send Confirmation Popup To
            </label>
            <select
              id="direct-connect-target"
              value={reqTargetMode}
              onChange={(e) =>
                setReqTargetMode(e.target.value as 'desktop' | 'mobile' | 'any')
              }
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
            >
              <option value="desktop">My Open Laptop / Desktop Tab</option>
              <option value="mobile">My Open Mobile Phone Tab</option>
              <option value="any">Any Other Open Tab on My Account</option>
            </select>
          </div>
          <div className="sm:col-span-6">
            <button
              type="submit"
              disabled={sendingRequest || !reqAgreementChecked || !isBrowserOnline}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-semibold text-[#050B14] hover:bg-emerald-400 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {sendingRequest
                  ? 'Sending Popup...'
                  : 'Send Confirm Popup (No Link)'}
              </span>
            </button>
          </div>
          <div className="sm:col-span-12">
            <ConsentCheckbox
              id="direct-connect-agreement-check"
              checked={reqAgreementChecked}
              onChange={(next) => {
                setReqAgreementChecked(next);
                if (error) setError('');
              }}
              title="Owner Authorization & User Agreement (Required):"
              description="I am requesting a connection strictly to my own signed-in CTRL account. It will only connect after I verify the code and tick both consent boxes on that device."
            />
          </div>
        </form>

        {activeConnectReq && (
          <div className="rounded-xl border border-emerald-500/40 bg-[#050B14] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-300">
                Waiting for confirmation popup on your{' '}
                {activeConnectReq.targetMode === 'desktop'
                  ? 'laptop / desktop'
                  : activeConnectReq.targetMode === 'mobile'
                    ? 'mobile phone'
                    : 'other open tab'}
                ...
              </p>
              <p className="text-xs text-slate-400">
                Verify this 6-digit code in the popup, tick both checkboxes, and
                tap <strong className="text-white">Confirm &amp; Connect</strong>.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1.5 text-center">
                <p className="text-[10px] uppercase tracking-wider text-emerald-300">
                  Match Code
                </p>
                <p className="font-mono text-lg font-bold tracking-[0.2em] text-white">
                  {activeConnectReq.verificationCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveConnectReq(null)}
                className="rounded-lg border border-white/12 px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Hide
              </button>
            </div>
          </div>
        )}

        {connectReqNotice && (
          <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            {connectReqNotice}
          </p>
        )}
      </section>

      {/* Step 1: Generate 2FA Pairing Link + Secret PIN */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
          <h3 className="text-base font-semibold text-white">
            Or Pair via 2FA Link &amp; Secret PIN
          </h3>
        </div>

        <form
          onSubmit={handleGeneratePairLink}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-6">
            <label
              htmlFor="my-pair-label"
              className="block text-xs text-slate-400 mb-1"
            >
              Mobile / Device Name
            </label>
            <input
              id="my-pair-label"
              type="text"
              value={pairLabel}
              onChange={(e) => setPairLabel(e.target.value)}
              placeholder="e.g. My Android Phone"
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="my-pair-exp"
              className="block text-xs text-slate-400 mb-1"
            >
              Link Valid For
            </label>
            <select
              id="my-pair-exp"
              value={pairMinutes}
              onChange={(e) => setPairMinutes(Number(e.target.value))}
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
            >
              <option value={15}>15 Minutes</option>
              <option value={30}>30 Minutes</option>
              <option value={120}>2 Hours</option>
              <option value={1440}>24 Hours</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={creatingPair || !pairAgreementChecked}
              className="w-full rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2 text-xs sm:text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {creatingPair ? 'Generating...' : 'Generate Link & PIN'}
            </button>
          </div>

          <div className="sm:col-span-12">
            <ConsentCheckbox
              id="my-pair-agreement-check"
              checked={pairAgreementChecked}
              onChange={(next) => {
                setPairAgreementChecked(next);
                if (error) setError('');
              }}
              title="User Agreement & Owner Authorization (Required):"
              description="I confirm this pairing link is strictly for my own authorized device and I accept the CTRL Terms of Service and Privacy Policy."
            />
          </div>
        </form>

        {latestPair && (
          <div className="rounded-xl border border-[#00E5FF]/40 bg-[#050B14] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-xs text-slate-300">
                Open this link on your mobile phone and enter the 6-digit
                verification PIN below:
              </p>
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 shrink-0">
                <span className="text-[11px] text-emerald-300 font-medium">
                  PIN:
                </span>
                <span className="font-mono text-base font-bold tracking-[0.2em] text-white">
                  {latestPair.pin}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy('pin', latestPair.pin)}
                  className="text-emerald-300 hover:text-white cursor-pointer"
                  aria-label="Copy pairing PIN"
                >
                  {copiedField === 'pin' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={latestPair.url}
                aria-label="Mobile pairing link"
                className="flex-1 min-w-0 rounded-lg bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-xs text-slate-200 outline-none"
              />
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy('url', latestPair.url)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-2 text-xs font-medium text-[#00E5FF] cursor-pointer"
                >
                  {copiedField === 'url' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedField === 'url' ? 'Copied' : 'Copy Link'}</span>
                </button>

                {typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator
                        .share({
                          title: 'CTRL Mobile Robot Pairing',
                          text: 'Open on your phone to pair with CTRL:',
                          url: latestPair.url,
                        })
                        .catch(() => {});
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 hover:border-[#7B61FF]/40 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowDesktopAgent((prev) => !prev)}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#7B61FF] hover:text-[#00E5FF] cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {showDesktopAgent
                ? 'Hide 24/7 Desktop / Server Background Agent'
                : 'Need 24/7 Desktop / Server Background Agent (Free)?'}
            </span>
          </button>
        </div>

        {showDesktopAgent && (
          <div className="rounded-xl border border-[#7B61FF]/30 bg-[#050B14] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-white">
                  Zero-Dependency Node.js Background Agent (`ctrl-desktop-agent.mjs`)
                </p>
                <p className="text-[11px] text-slate-400">
                  Run on Windows, macOS, or Linux servers to stay online 24/7
                  without keeping a browser tab open.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy('agent', desktopAgentCode)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                >
                  {copiedField === 'agent' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedField === 'agent' ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([desktopAgentCode], {
                      type: 'text/javascript',
                    });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'ctrl-desktop-agent.mjs';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B61FF]/20 border border-[#7B61FF]/40 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#7B61FF]/30 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .mjs</span>
                </button>
              </div>
            </div>
            <pre className="max-h-40 overflow-auto rounded-lg bg-[#07101F] p-3 font-mono text-[11px] text-slate-300">
              {desktopAgentCode}
            </pre>
          </div>
        )}
      </section>

      {/* Step 2: Paired Personal Mobile Robots & Installed App Launcher */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white">
            2. Connected Personal Devices ({devices.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowSecurityLog((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[#00E5FF] cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>
              {showSecurityLog ? 'Hide Security Log' : 'View Security Log'} (
              {securityEvents.length})
            </span>
          </button>
        </div>

        {showSecurityLog && (
          <div className="ctrl-glass rounded-2xl p-4 space-y-2 border border-amber-500/25">
            <p className="text-xs font-semibold text-amber-300">
              Anti-Hijack Security &amp; Access Events
            </p>
            {securityEvents.length === 0 ? (
              <p className="text-xs text-slate-400">
                No security alerts or failed PIN attempts recorded for your
                account.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                {securityEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <span className="text-slate-200">{ev.detail}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {devices.length === 0 ? (
          <div className="ctrl-glass rounded-2xl p-10 text-center space-y-2">
            <Smartphone
              className="h-8 w-8 text-[#00E5FF] mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-white">
              No mobile phone or device paired yet.
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Generate a 2FA pairing link &amp; PIN above, open it on your
              phone, and your phone&apos;s apps and remote controls will appear
              right here.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {devices.map((dev) => {
              const Icon =
                dev.kind === 'Mobile'
                  ? Smartphone
                  : dev.kind === 'Laptop'
                    ? Laptop
                    : dev.kind === 'Server'
                      ? Server
                      : Monitor;
              const filterText = (appSearch[dev.id] || '').trim().toLowerCase();
              const visibleApps = (dev.apps || []).filter(
                (a) =>
                  !filterText ||
                  a.name.toLowerCase().includes(filterText) ||
                  a.category.toLowerCase().includes(filterText)
              );
              const selectedCmdType = cmdType[dev.id] || 'alert';

              return (
                <article
                  key={dev.id}
                  className="ctrl-glass rounded-2xl p-5 space-y-5 border border-white/10"
                >
                  {/* Device Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-white/8">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/30 text-[#00E5FF]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-semibold text-white truncate">
                            {dev.deviceName}
                          </h4>
                          <span
                            className={`text-xs font-mono ${
                              dev.isOnline
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                            }`}
                          >
                            · {dev.isOnline ? 'Robot Online' : 'Standby'}
                          </span>
                          {dev.locked && (
                            <span className="text-xs font-mono text-amber-300">
                              · Control Locked
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate">
                          {dev.kind} · {dev.platform} · Battery: {dev.battery} ·
                          Screen: {dev.viewport}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleLock(dev)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          dev.locked
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                            : 'border-white/12 bg-[#07101F] text-slate-200 hover:border-[#00E5FF]/40'
                        }`}
                      >
                        {dev.locked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" />
                        )}
                        <span>{dev.locked ? 'Unlock' : 'Lock Controls'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleRevokeDevice(dev)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Disconnect</span>
                      </button>
                    </div>
                  </div>

                  {/* Mobile System Controls Bar */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={dev.locked}
                      onClick={() =>
                        void handleSendCommand(
                          dev.id,
                          'ring-siren',
                          'Find Phone Alarm',
                          'Ring Phone Siren'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 disabled:opacity-40 cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-[#00E5FF]" />
                      <span>Ring Siren</span>
                    </button>

                    <button
                      type="button"
                      disabled={dev.locked}
                      onClick={() =>
                        void handleSendCommand(
                          dev.id,
                          'screen-flash',
                          'Screen Strobe Alert',
                          'Flash Phone Screen'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 disabled:opacity-40 cursor-pointer"
                    >
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      <span>Flash Screen</span>
                    </button>

                    <button
                      type="button"
                      disabled={dev.locked}
                      onClick={() =>
                        void handleSendCommand(
                          dev.id,
                          'vibrate',
                          'Haptic Ping',
                          'Vibrate Phone'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#7B61FF]/40 disabled:opacity-40 cursor-pointer"
                    >
                      <Vibrate className="h-3.5 w-3.5 text-[#7B61FF]" />
                      <span>Vibrate</span>
                    </button>

                    <button
                      type="button"
                      disabled={dev.locked}
                      onClick={() =>
                        void handleSendCommand(
                          dev.id,
                          'request-location',
                          'GPS Ping',
                          'Request Phone Location'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-emerald-500/40 disabled:opacity-40 cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Request GPS</span>
                    </button>

                    {dev.lastLocation && (
                      <button
                        type="button"
                        onClick={() => setGpsModalDevice(dev)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          View Map: {dev.lastLocation.lat.toFixed(4)},{' '}
                          {dev.lastLocation.lng.toFixed(4)}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Mobile Installed Apps Launcher Grid */}
                  <div className="rounded-xl border border-white/8 bg-[#07101F] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <AppWindow className="h-4 w-4 text-[#00E5FF]" />
                          <span>
                            Phone Apps List ({dev.apps?.length || 0}) — Click to
                            Open on Mobile
                          </span>
                        </h5>
                        {onOpenChatSync && (
                          <button
                            type="button"
                            onClick={() => onOpenChatSync('all')}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>Sync Chats</span>
                          </button>
                        )}
                      </div>

                      <div className="relative w-full sm:w-52">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                        <input
                          type="text"
                          value={appSearch[dev.id] || ''}
                          onChange={(e) =>
                            setAppSearch((p) => ({
                              ...p,
                              [dev.id]: e.target.value,
                            }))
                          }
                          placeholder="Filter mobile apps..."
                          aria-label={`Filter apps on ${dev.deviceName}`}
                          className="w-full rounded-lg bg-[#050B14] border border-white/10 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                        />
                      </div>
                    </div>

                    {visibleApps.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No matching apps synced on this device.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                        {visibleApps.map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            disabled={dev.locked}
                            onClick={() =>
                              void handleSendCommand(
                                dev.id,
                                'launch-app',
                                app.packageOrUri,
                                app.name
                              )
                            }
                            className="rounded-xl border border-white/10 bg-[#050B14] p-2.5 text-left hover:border-[#00E5FF]/50 hover:bg-[#00E5FF]/10 disabled:opacity-40 transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-white truncate">
                              {app.name}
                            </p>
                            <p className="text-[10px] font-mono text-[#00E5FF] truncate mt-0.5">
                              {app.category} · Launch
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Custom Remote Command Bar */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedCmdType}
                      onChange={(e) =>
                        setCmdType((p) => ({
                          ...p,
                          [dev.id]: e.target.value as
                            | 'alert'
                            | 'open-url'
                            | 'clipboard-push'
                            | 'launch-app',
                        }))
                      }
                      aria-label={`Custom command type for ${dev.deviceName}`}
                      className="rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-slate-200 outline-none focus:border-[#00E5FF]"
                    >
                      <option value="alert">Send Phone Alert</option>
                      <option value="open-url">Open Web URL</option>
                      <option value="clipboard-push">Push Clipboard Text</option>
                      <option value="launch-app">Launch Custom App URI</option>
                    </select>

                    <div className="flex flex-1 gap-2">
                      <input
                        type="text"
                        value={cmdInput[dev.id] || ''}
                        onChange={(e) =>
                          setCmdInput((p) => ({
                            ...p,
                            [dev.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          selectedCmdType === 'open-url'
                            ? 'https://...'
                            : selectedCmdType === 'launch-app'
                              ? 'whatsapp://send or https://...'
                              : 'Type alert message or clipboard text...'
                        }
                        className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                      />
                      <button
                        type="button"
                        disabled={dev.locked}
                        onClick={() =>
                          void handleSendCommand(
                            dev.id,
                            selectedCmdType,
                            cmdInput[dev.id] || '',
                            selectedCmdType === 'launch-app'
                              ? 'Custom App Launch'
                              : 'CTRL Mobile Command'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        {selectedCmdType === 'open-url' ? (
                          <ExternalLink className="h-3.5 w-3.5" />
                        ) : selectedCmdType === 'clipboard-push' ? (
                          <Clipboard className="h-3.5 w-3.5" />
                        ) : selectedCmdType === 'alert' ? (
                          <Bell className="h-3.5 w-3.5" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>Run</span>
                      </button>
                    </div>
                  </div>

                  {cmdFeedback[dev.id] && (
                    <p className="text-xs font-mono text-[#00E5FF]">
                      {cmdFeedback[dev.id]}
                    </p>
                  )}

                  {dev.commands.length > 0 && (
                    <div className="border-t border-white/8 pt-3 space-y-1 text-xs text-slate-400">
                      <p className="font-medium text-slate-300">
                        Recent Mobile Commands
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {dev.commands.slice(0, 4).map((c) => (
                          <span
                            key={c.id}
                            className="rounded-lg border border-white/8 bg-[#07101F] px-2.5 py-1 text-[11px]"
                          >
                            <span className="text-white">{c.title}</span> ·{' '}
                            <span className="font-mono text-[#00E5FF]">
                              {c.status}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* In-App GPS Location & Map Viewer Modal */}
      {gpsModalDevice?.lastLocation && (() => {
        const { lat, lng, accuracy } = gpsModalDevice.lastLocation;
        const delta = 0.012;
        const osmBbox = `${(lng - delta).toFixed(6)},${(lat - delta).toFixed(6)},${(lng + delta).toFixed(6)},${(lat + delta).toFixed(6)}`;
        const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(osmBbox)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`;
        const coordString = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inapp-gps-title"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050B14]/85 p-4 backdrop-blur-md"
          >
            <div className="ctrl-glass w-full max-w-2xl rounded-2xl border border-emerald-500/35 bg-[#07101F] p-5 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                    Inside CTRL · Device GPS Telemetry
                  </p>
                  <h3
                    id="inapp-gps-title"
                    className="text-lg font-semibold text-white mt-0.5"
                  >
                    {gpsModalDevice.deviceName} Location
                  </h3>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    Lat: {lat.toFixed(6)} · Lng: {lng.toFixed(6)}
                    {typeof accuracy === 'number'
                      ? ` · ±${Math.round(accuracy)}m`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(`gps-${gpsModalDevice.id}`, coordString)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                  >
                    {copiedField === `gps-${gpsModalDevice.id}` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedField === `gps-${gpsModalDevice.id}`
                        ? 'Copied'
                        : 'Copy GPS'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGpsModalDevice(null)}
                    aria-label="Close GPS map viewer"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 overflow-hidden bg-[#050B14] h-80">
                <iframe
                  title={`GPS map for ${gpsModalDevice.deviceName}`}
                  src={osmEmbedUrl}
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};


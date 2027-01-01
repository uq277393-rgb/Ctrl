import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  Smartphone,
  Monitor,
  Laptop,
  Server,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  ExternalLink,
  Power,
  Bell,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
  MapPin,
  AppWindow,
  Plus,
  Trash2,
  Sun,
  MessageSquare,
  Send,
  WifiOff,
  Vibrate,
} from 'lucide-react';
import { apiFetch, getWebSocketUrl, readApiJson } from '../utils/api';
import { ConsentCheckbox } from './ConsentCheckbox';
import type {
  DeviceKind,
  MobileAppCategory,
  MobileAppEntry,
  MobileRemoteCommandType,
} from '../types';

interface EnrollDeviceViewProps {
  token: string;
  onExitEnroll: () => void;
}

interface InviteDetails {
  label: string;
  ownerName: string;
  requiresPin: boolean;
  expiresAt: string;
  singleUse: boolean;
}

interface IncomingCommand {
  id: string;
  type: MobileRemoteCommandType;
  title: string;
  payload: string;
  createdAt: string;
}

interface ExtendedNav extends Navigator {
  deviceMemory?: number;
  connection?: { effectiveType?: string; downlink?: number };
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
}

const DEFAULT_MOBILE_APPS: MobileAppEntry[] = [
  {
    id: 'app-whatsapp',
    name: 'WhatsApp',
    packageOrUri: 'whatsapp://send',
    category: 'Communication',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-youtube',
    name: 'YouTube',
    packageOrUri: 'https://m.youtube.com',
    category: 'Media',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-dialer',
    name: 'Phone Dialer',
    packageOrUri: 'tel:',
    category: 'Communication',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-messages',
    name: 'Messages (SMS)',
    packageOrUri: 'sms:',
    category: 'Communication',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-mail',
    name: 'Email Client',
    packageOrUri: 'mailto:',
    category: 'Communication',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-maps',
    name: 'Maps & GPS',
    packageOrUri: 'https://maps.google.com',
    category: 'Utility',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-instagram',
    name: 'Instagram',
    packageOrUri: 'https://www.instagram.com',
    category: 'Social',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-telegram',
    name: 'Telegram',
    packageOrUri: 'tg://resolve',
    category: 'Communication',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-chrome',
    name: 'Web Browser',
    packageOrUri: 'https://www.google.com',
    category: 'Browser',
    platform: 'Mobile',
    source: 'preset',
  },
  {
    id: 'app-spotify',
    name: 'Spotify Music',
    packageOrUri: 'https://open.spotify.com',
    category: 'Media',
    platform: 'Mobile',
    source: 'preset',
  },
];

const SAFE_APP_URI_REGEX =
  /^(https?:|tel:|sms:|mailto:|whatsapp:|youtube:|tg:|instagram:|fb:|spotify:|geo:|maps:|zoomus:|slack:|discord:)/i;

function isSafeAppUri(uri: string): boolean {
  const trimmed = uri.trim();
  if (!trimmed || trimmed.length > 400) return false;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return false;
  return SAFE_APP_URI_REGEX.test(trimmed);
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function guessDeviceKind(): DeviceKind {
  const ua = navigator.userAgent.toLowerCase();
  if (/android|iphone|ipad|ipod|mobile/.test(ua)) return 'Mobile';
  if (/macbook/.test(ua)) return 'Laptop';
  return 'Desktop';
}

function guessDeviceName(kind: DeviceKind): string {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Mac/i.test(ua)) return kind === 'Laptop' ? 'MacBook' : 'Mac Workstation';
  if (/Linux/i.test(ua)) return 'Linux System';
  return `${kind} Device`;
}

const PAIRED_SESSION_KEY = 'ctrl_paired_device_session';
const OFFLINE_MSG_QUEUE_KEY = 'ctrl_offline_msg_queue';

interface PersistedDeviceSession {
  deviceToken: string;
  deviceName: string;
  apps: MobileAppEntry[];
  receivedCommands: IncomingCommand[];
  lastHeartbeat: string;
  strictConfirm: boolean;
  pendingAppsSync?: boolean;
}

interface QueuedSyncMessage {
  id: string;
  app: 'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'custom';
  sender: string;
  contact: string;
  text: string;
  createdAt: string;
}

function readPersistedSession(): PersistedDeviceSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PAIRED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedDeviceSession;
    return parsed && typeof parsed.deviceToken === 'string' && parsed.deviceToken
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function writePersistedSession(session: PersistedDeviceSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(PAIRED_SESSION_KEY);
    } else {
      window.localStorage.setItem(PAIRED_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

function readOfflineMsgQueue(): QueuedSyncMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_MSG_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineMsgQueue(queue: QueuedSyncMessage[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_MSG_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage errors
  }
}

export const EnrollDeviceView: React.FC<EnrollDeviceViewProps> = ({
  token,
  onExitEnroll,
}) => {
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [inviteError, setInviteError] = useState('');
  const [inviteInfo, setInviteInfo] = useState<InviteDetails | null>(null);

  const defaultKind = guessDeviceKind();
  const [deviceName, setDeviceName] = useState(() =>
    guessDeviceName(defaultKind)
  );
  const [ownerName, setOwnerName] = useState('');
  const [kind, setKind] = useState<DeviceKind>(defaultKind);
  const [pairingPin, setPairingPin] = useState('');
  const [permissionChecked, setPermissionChecked] = useState(false);
  const [agreementChecked, setAgreementChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Connected Robot Session State (persisted locally for offline operation)
  const initialSaved = useRef<PersistedDeviceSession | null>(readPersistedSession());
  const [deviceToken, setDeviceToken] = useState<string | null>(
    () => initialSaved.current?.deviceToken || null
  );
  const [connectedName, setConnectedName] = useState(
    () => initialSaved.current?.deviceName || ''
  );
  const [lastHeartbeat, setLastHeartbeat] = useState<string>(
    () => initialSaved.current?.lastHeartbeat || ''
  );
  const [isLocked, setIsLocked] = useState(false);
  const [strictConfirm, setStrictConfirm] = useState(
    () => initialSaved.current?.strictConfirm ?? true
  );
  const [receivedCommands, setReceivedCommands] = useState<IncomingCommand[]>(
    () => initialSaved.current?.receivedCommands || []
  );
  const [isDeviceOnline, setIsDeviceOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingAppsSync, setPendingAppsSync] = useState<boolean>(
    () => Boolean(initialSaved.current?.pendingAppsSync)
  );
  const [offlineMsgQueue, setOfflineMsgQueue] =
    useState<QueuedSyncMessage[]>(readOfflineMsgQueue);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewCmdId, setPreviewCmdId] = useState<string | null>(null);
  const [disconnectedMsg, setDisconnectedMsg] = useState('');

  // Robot Hardware & App Registry Controls
  const [apps, setApps] = useState<MobileAppEntry[]>(
    () =>
      Array.isArray(initialSaved.current?.apps) && initialSaved.current!.apps.length > 0
        ? initialSaved.current!.apps
        : DEFAULT_MOBILE_APPS
  );
  const [newAppName, setNewAppName] = useState('');
  const [newAppUri, setNewAppUri] = useState('');
  const [newAppCat, setNewAppCat] = useState<MobileAppCategory>('Utility');
  const [appsSyncMsg, setAppsSyncMsg] = useState('');

  // Sync chat message from paired phone to CTRL dashboard
  const [syncApp, setSyncApp] = useState<'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'custom'>('whatsapp');
  const [syncSender, setSyncSender] = useState('');
  const [syncContact, setSyncContact] = useState('');
  const [syncText, setSyncText] = useState('');
  const [syncMsgConsent, setSyncMsgConsent] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncChatStatus, setSyncChatStatus] = useState('');

  // Active siren / flash / wake lock / pending confirmation UI
  const [sirenActive, setSirenActive] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [pendingAppLaunch, setPendingAppLaunch] =
    useState<IncomingCommand | null>(null);
  const [robotStatusBanner, setRobotStatusBanner] = useState('');

  const sirenCtxRef = useRef<AudioContext | null>(null);
  const sirenTimerRef = useRef<number | null>(null);
  const wakeSentinelRef = useRef<WakeLockSentinel | null>(null);
  const strictConfirmRef = useRef(strictConfirm);
  strictConfirmRef.current = strictConfirm;

  const stopSiren = useCallback(() => {
    if (sirenTimerRef.current !== null) {
      window.clearInterval(sirenTimerRef.current);
      sirenTimerRef.current = null;
    }
    if (sirenCtxRef.current) {
      void sirenCtxRef.current.close().catch(() => {});
      sirenCtxRef.current = null;
    }
    setSirenActive(false);
  }, []);

  const startSiren = useCallback(() => {
    stopSiren();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      sirenCtxRef.current = ctx;
      setSirenActive(true);

      let toggle = false;
      const pulse = () => {
        if (!sirenCtxRef.current) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = toggle ? 940 : 680;
        toggle = !toggle;
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      };
      pulse();
      sirenTimerRef.current = window.setInterval(pulse, 450);
      window.setTimeout(() => {
        stopSiren();
      }, 12000);
    } catch {
      setRobotStatusBanner(
        'Audio siren blocked by browser autoplay policy — tap anywhere on the page to enable audio.'
      );
    }
  }, [stopSiren]);

  useEffect(() => {
    return () => {
      stopSiren();
      if (wakeSentinelRef.current) {
        void wakeSentinelRef.current.release().catch(() => {});
      }
    };
  }, [stopSiren]);

  // Persist active paired session locally for seamless offline operation
  useEffect(() => {
    if (!deviceToken) return;
    writePersistedSession({
      deviceToken,
      deviceName: connectedName || deviceName.trim() || 'Paired Device',
      apps,
      receivedCommands,
      lastHeartbeat,
      strictConfirm,
      pendingAppsSync,
    });
  }, [
    deviceToken,
    connectedName,
    deviceName,
    apps,
    receivedCommands,
    lastHeartbeat,
    strictConfirm,
    pendingAppsSync,
  ]);

  useEffect(() => {
    if (deviceToken) {
      setLoadingInvite(false);
      return;
    }
    let active = true;
    apiFetch(`/api/pair/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await readApiJson<{
          ok?: boolean;
          error?: string;
          invite?: InviteDetails;
        }>(res);
        if (!active) return;
        if (!res.ok || !data.ok || !data.invite) {
          setInviteError(
            data.error || 'This pairing link is invalid or expired.'
          );
        } else {
          setInviteInfo(data.invite);
        }
      })
      .catch(() => {
        if (active) setInviteError('Unable to verify pairing link with server.');
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [token, deviceToken]);

  const readLiveTelemetry = useCallback(async () => {
    const nav = navigator as ExtendedNav;
    let battery = 'Not exposed';
    if (nav.getBattery) {
      try {
        const b = await nav.getBattery();
        battery = `${Math.round(b.level * 100)}%${b.charging ? ' · Charging' : ''}`;
      } catch {
        battery = 'Unavailable';
      }
    }
    const netLabel = nav.connection?.effectiveType
      ? nav.connection.effectiveType.toUpperCase()
      : navigator.onLine
        ? 'Online'
        : 'Offline';

    return {
      platform: navigator.platform || 'Mobile Web Client',
      cpuCores: navigator.hardwareConcurrency
        ? `${navigator.hardwareConcurrency} Threads`
        : 'Unknown',
      memoryInfo: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'Restricted',
      viewport: `${window.innerWidth}×${window.innerHeight}`,
      battery,
      networkInfo: netLabel,
    };
  }, []);

  const syncAppsToServer = useCallback(
    async (nextApps: MobileAppEntry[], activeToken: string) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingAppsSync(true);
        setAppsSyncMsg('Saved offline — will sync apps when online.');
        return;
      }
      try {
        const res = await apiFetch('/api/device/apps', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({ apps: nextApps }),
        });
        const data = await readApiJson<{ ok?: boolean }>(res);
        if (res.ok && data.ok) {
          setPendingAppsSync(false);
          setAppsSyncMsg(`Synced ${nextApps.length} apps to your dashboard.`);
          window.setTimeout(() => setAppsSyncMsg(''), 2500);
        } else {
          setPendingAppsSync(true);
        }
      } catch {
        setPendingAppsSync(true);
        setAppsSyncMsg('Saved offline — will sync apps when online.');
      }
    },
    []
  );

  const flushOfflineMessages = useCallback(
    async (activeToken: string) => {
      const queue = readOfflineMsgQueue();
      if (queue.length === 0) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const remaining: QueuedSyncMessage[] = [];
      let syncedCount = 0;
      for (const msg of queue) {
        try {
          const res = await apiFetch('/api/device/messages/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${activeToken}`,
            },
            body: JSON.stringify({
              app: msg.app,
              sender: msg.sender,
              contact: msg.contact,
              text: msg.text,
              direction: 'inbound',
              userConsent: true,
              permissionConsent: true,
            }),
          });
          if (res.ok) {
            syncedCount += 1;
          } else {
            remaining.push(msg);
          }
        } catch {
          remaining.push(msg);
        }
      }
      writeOfflineMsgQueue(remaining);
      setOfflineMsgQueue(remaining);
      if (syncedCount > 0) {
        setSyncChatStatus(`Synced ${syncedCount} offline queued message(s)!`);
        window.setTimeout(() => setSyncChatStatus(''), 3000);
      }
    },
    []
  );

  useEffect(() => {
    const onOnline = () => {
      setIsDeviceOnline(true);
      if (deviceToken) {
        void flushOfflineMessages(deviceToken);
        if (pendingAppsSync) {
          void syncAppsToServer(apps, deviceToken);
        }
      }
    };
    const onOffline = () => {
      setIsDeviceOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [deviceToken, pendingAppsSync, apps, flushOfflineMessages, syncAppsToServer]);

  const handleApproveEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceName.trim()) {
      setSubmitError('Please enter a name for this device.');
      return;
    }
    if (inviteInfo?.requiresPin && pairingPin.trim().length < 4) {
      setSubmitError('Enter the 6-digit Pairing PIN shown on your dashboard.');
      return;
    }
    if (!permissionChecked || !agreementChecked) {
      setSubmitError(
        'Please tick both the User Device Permission and User Agreement checkboxes to pair this device.'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const telemetry = await readLiveTelemetry();
      const res = await apiFetch('/api/pair/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          pin: pairingPin.trim(),
          consent: true,
          permissionConsent: true,
          userAgreementAccepted: true,
          deviceName: deviceName.trim(),
          ownerName: ownerName.trim() || inviteInfo?.ownerName || 'Device Owner',
          kind,
          strictConfirm: true,
          apps,
          ...telemetry,
        }),
      });
      const data = await readApiJson<{
        ok?: boolean;
        error?: string;
        deviceToken?: string;
        deviceName?: string;
      }>(res);

      if (!res.ok || !data.ok || !data.deviceToken) {
        setSubmitError(data.error || 'Could not pair this device.');
        setSubmitting(false);
        return;
      }

      setDeviceToken(data.deviceToken);
      setConnectedName(data.deviceName || deviceName.trim());
      setLastHeartbeat(new Date().toLocaleTimeString());
    } catch {
      setSubmitError('Unable to reach CTRL server while pairing.');
    } finally {
      setSubmitting(false);
    }
  };

  const launchAppUri = useCallback((uri: string) => {
    if (!isSafeAppUri(uri)) return;
    if (/^(tel:|sms:|mailto:|whatsapp:|youtube:|tg:|instagram:|fb:|spotify:|geo:|maps:|zoomus:|slack:|discord:)/i.test(uri)) {
      window.location.href = uri;
    } else {
      // Keep web URLs inside CTRL rather than navigating the tab outside
      setRobotStatusBanner(`URL ready inside CTRL: ${uri}`);
    }
  }, []);

  const executeIncomingCommand = useCallback(
    async (cmd: IncomingCommand, activeToken: string) => {
      if (cmd.type === 'vibrate' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([220, 80, 220, 80, 220]);
        setRobotStatusBanner('Executed haptic mobile vibration.');
      }

      if (cmd.type === 'ring-siren') {
        startSiren();
        if (typeof navigator.vibrate === 'function') {
          navigator.vibrate([350, 120, 350, 120, 350]);
        }
        setRobotStatusBanner('Find-My-Phone Siren activated from CTRL.');
      }

      if (cmd.type === 'screen-flash') {
        setFlashActive(true);
        window.setTimeout(() => setFlashActive(false), 4000);
        setRobotStatusBanner('Screen visual strobe activated.');
      }

      if (cmd.type === 'alert') {
        setRobotStatusBanner(`CTRL Alert: ${cmd.payload}`);
        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(cmd.title || 'CTRL Alert', { body: cmd.payload });
          } catch {
            // Ignore notification errors
          }
        }
      }

      if (cmd.type === 'clipboard-push') {
        try {
          await navigator.clipboard.writeText(cmd.payload);
          setRobotStatusBanner('Clipboard updated from CTRL dashboard.');
        } catch {
          setRobotStatusBanner('Clipboard text received — tap Copy below.');
        }
      }

      if (cmd.type === 'launch-app' && isSafeAppUri(cmd.payload)) {
        if (strictConfirmRef.current) {
          setPendingAppLaunch(cmd);
          setRobotStatusBanner(
            `Launch request ready: ${cmd.title}. Tap "Launch App Now" to open.`
          );
        } else {
          launchAppUri(cmd.payload);
        }
      }

      if (cmd.type === 'open-url' && isSafeHttpUrl(cmd.payload)) {
        setPreviewCmdId(cmd.id);
        setRobotStatusBanner(`Link received: ${cmd.payload}`);
      }

      if (cmd.type === 'request-location') {
        if (typeof navigator.geolocation !== 'undefined') {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              try {
                await apiFetch('/api/device/location', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${activeToken}`,
                  },
                  body: JSON.stringify({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy,
                  }),
                });
                setRobotStatusBanner(
                  'Shared live GPS location back to your CTRL dashboard.'
                );
              } catch {
                // Ignore
              }
            },
            () => {
              setRobotStatusBanner(
                'GPS permission was denied or unavailable on this phone.'
              );
            },
            { enableHighAccuracy: true, timeout: 8000 }
          );
        } else {
          setRobotStatusBanner('Geolocation is unavailable in this browser.');
        }
      }

      try {
        await apiFetch(`/api/device/commands/${encodeURIComponent(cmd.id)}/ack`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Ignore ack error
      }
    },
    [launchAppUri, startSiren]
  );

  // Real-time WebSocket command push + periodic telemetry heartbeat while connected
  useEffect(() => {
    if (!deviceToken) return;
    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const applyIncomingCommands = (incoming: IncomingCommand[]) => {
      if (!incoming.length) return;
      setReceivedCommands((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const fresh = incoming.filter((c) => !seen.has(c.id));
        if (fresh.length === 0) return prev;
        for (const cmd of fresh) {
          void executeIncomingCommand(cmd, deviceToken);
        }
        return [...fresh, ...prev].slice(0, 25);
      });
    };

    const connectWs = () => {
      if (cancelled) return;
      ws = new WebSocket(getWebSocketUrl());

      ws.addEventListener('open', () => {
        ws?.send(
          JSON.stringify({
            type: 'device-auth',
            deviceToken,
          })
        );
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            locked?: boolean;
            commands?: IncomingCommand[];
          };
          if (msg.type === 'device-ready') {
            setLastHeartbeat(new Date().toLocaleTimeString());
            if (typeof msg.locked === 'boolean') setIsLocked(msg.locked);
          } else if (msg.type === 'device-lock-changed') {
            setIsLocked(Boolean(msg.locked));
          } else if (msg.type === 'commands' && Array.isArray(msg.commands)) {
            setLastHeartbeat(new Date().toLocaleTimeString());
            applyIncomingCommands(msg.commands);
          } else if (msg.type === 'device-revoked') {
            writePersistedSession(null);
            setDeviceToken(null);
            setDisconnectedMsg(
              'This mobile robot session was disconnected or revoked.'
            );
          }
        } catch {
          // Ignore malformed frame
        }
      });

      ws.addEventListener('close', () => {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connectWs, 3000);
        }
      });
    };

    connectWs();

    const tickTelemetry = async () => {
      try {
        const telemetry = await readLiveTelemetry();
        const res = await apiFetch('/api/device/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${deviceToken}`,
          },
          body: JSON.stringify({
            viewport: telemetry.viewport,
            battery: telemetry.battery,
            networkInfo: telemetry.networkInfo,
          }),
        });

        if (res.status === 401) {
          if (!cancelled) {
            writePersistedSession(null);
            setDeviceToken(null);
            setDisconnectedMsg(
              'This mobile robot session was disconnected or revoked.'
            );
          }
          return;
        }

        const data = await readApiJson<{
          ok?: boolean;
          locked?: boolean;
          commands?: IncomingCommand[];
        }>(res);
        if (!cancelled && data.ok) {
          setLastHeartbeat(new Date().toLocaleTimeString());
          if (typeof data.locked === 'boolean') setIsLocked(data.locked);
          if (Array.isArray(data.commands) && data.commands.length > 0) {
            applyIncomingCommands(data.commands);
          }
        }
      } catch {
        // Retry next interval
      }
    };

    const interval = window.setInterval(tickTelemetry, 12000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (ws && ws.readyState <= WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [deviceToken, readLiveTelemetry, executeIncomingCommand]);

  const handleToggleStrictConfirm = async () => {
    if (!deviceToken) return;
    const next = !strictConfirm;
    setStrictConfirm(next);
    try {
      await apiFetch('/api/device/security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${deviceToken}`,
        },
        body: JSON.stringify({ strictConfirm: next }),
      });
    } catch {
      // Ignore
    }
  };

  const handleToggleWakeLock = async () => {
    const nav = navigator as ExtendedNav;
    if (!nav.wakeLock) {
      setRobotStatusBanner('Screen Wake Lock is not supported in this browser.');
      return;
    }
    try {
      if (wakeLockActive && wakeSentinelRef.current) {
        await wakeSentinelRef.current.release();
        wakeSentinelRef.current = null;
        setWakeLockActive(false);
      } else {
        const sentinel = await nav.wakeLock.request('screen');
        sentinel.addEventListener('release', () => {
          setWakeLockActive(false);
          wakeSentinelRef.current = null;
        });
        wakeSentinelRef.current = sentinel;
        setWakeLockActive(true);
      }
    } catch {
      setRobotStatusBanner('Unable to lock screen awake in current browser tab.');
    }
  };

  const handleAddCustomApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newAppName.trim();
    const uri = newAppUri.trim();
    if (!name || !uri) return;
    if (!isSafeAppUri(uri)) {
      setAppsSyncMsg(
        'Enter a valid app URI (e.g. https://..., whatsapp://, tel:, spotify://).'
      );
      return;
    }
    const nextEntry: MobileAppEntry = {
      id: `custom-${Date.now()}`,
      name,
      packageOrUri: uri,
      category: newAppCat,
      platform: 'Mobile',
      source: 'user',
    };
    const nextApps = [nextEntry, ...apps].slice(0, 80);
    setApps(nextApps);
    setNewAppName('');
    setNewAppUri('');
    if (deviceToken) {
      await syncAppsToServer(nextApps, deviceToken);
    }
  };

  const handleRemoveApp = async (id: string) => {
    const nextApps = apps.filter((a) => a.id !== id);
    setApps(nextApps);
    if (deviceToken) {
      await syncAppsToServer(nextApps, deviceToken);
    }
  };

  const handleSyncChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceToken || !syncText.trim()) return;
    if (!syncMsgConsent) {
      setSyncChatStatus('Please tick the User Permission checkbox before syncing a message.');
      return;
    }
    const payload: QueuedSyncMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      app: syncApp,
      sender: syncSender.trim() || syncContact.trim() || 'Mobile Contact',
      contact: syncContact.trim(),
      text: syncText.trim(),
      createdAt: new Date().toISOString(),
    };
    const queueOfflineMsg = () => {
      const nextQueue = [...readOfflineMsgQueue(), payload].slice(-50);
      writeOfflineMsgQueue(nextQueue);
      setOfflineMsgQueue(nextQueue);
      setSyncText('');
      setSyncChatStatus(
        `Queued offline (${nextQueue.length}) — will sync automatically when online!`
      );
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      queueOfflineMsg();
      return;
    }

    setSyncBusy(true);
    setSyncChatStatus('');
    try {
      const res = await apiFetch('/api/device/messages/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${deviceToken}`,
        },
        body: JSON.stringify({
          app: payload.app,
          sender: payload.sender,
          contact: payload.contact,
          text: payload.text,
          direction: 'inbound',
          userConsent: true,
          permissionConsent: true,
        }),
      });
      const data = await readApiJson<{ ok?: boolean }>(res);
      if (res.ok && data.ok) {
        setSyncText('');
        setSyncChatStatus('Synced live to CTRL App & Chat Sync inbox!');
        window.setTimeout(() => setSyncChatStatus(''), 3000);
      } else {
        setSyncChatStatus(String(data.error || 'Could not sync message.'));
      }
    } catch {
      queueOfflineMsg();
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSelfDisconnect = async () => {
    if (!deviceToken) return;
    stopSiren();
    try {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await apiFetch('/api/device/disconnect', {
          method: 'POST',
          headers: { Authorization: `Bearer ${deviceToken}` },
        });
      }
    } catch {
      // Clear local session even if offline
    }
    writePersistedSession(null);
    writeOfflineMsgQueue([]);
    setOfflineMsgQueue([]);
    setPendingAppsSync(false);
    setDeviceToken(null);
    setDisconnectedMsg('You have disconnected this mobile robot from CTRL.');
  };

  const handleCopyPayload = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#050B14] text-slate-100 flex items-center justify-center p-4 relative">
      {/* Screen Strobe Visual Alert Overlay */}
      {flashActive && (
        <div
          onClick={() => setFlashActive(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#00E5FF] text-[#050B14] animate-pulse cursor-pointer p-6 text-center"
        >
          <Zap className="h-16 w-16 mb-3" />
          <p className="text-2xl font-bold">CTRL MOBILE VISUAL PING</p>
          <p className="text-sm font-medium mt-1">Tap anywhere to dismiss</p>
        </div>
      )}

      <div className="ctrl-glass w-full max-w-2xl rounded-2xl p-5 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/20 border border-[#00E5FF]/35">
              <ShieldCheck
                className="h-5 w-5 text-[#00E5FF]"
                aria-hidden="true"
              />
            </span>
            <div>
              <p className="text-base font-semibold text-white">
                CTRL Mobile Robot
              </p>
              <p className="text-xs text-slate-400">
                2FA PIN-Verified Personal Device Bridge
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitEnroll}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Open Workspace
          </button>
        </div>

        {loadingInvite ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Verifying pairing link...
          </div>
        ) : inviteError || disconnectedMsg ? (
          <div className="space-y-4 py-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <XCircle
                className="h-5 w-5 shrink-0 text-amber-300 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-white">
                  {disconnectedMsg
                    ? 'Mobile Robot Disconnected'
                    : 'Pairing Link Unavailable'}
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  {disconnectedMsg || inviteError}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitEnroll}
              className="w-full rounded-xl bg-[#00E5FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
            >
              Return to CTRL
            </button>
          </div>
        ) : deviceToken ? (
          /* CONNECTED MOBILE ROBOT CONSOLE */
          <div className="space-y-5">
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                isLocked
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-emerald-500/30 bg-emerald-500/10'
              }`}
            >
              <div className="flex items-start gap-3">
                {isLocked ? (
                  <Lock className="h-5 w-5 shrink-0 text-amber-300 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                )}
                <div>
                  <p className="text-sm font-semibold text-white">
                    {connectedName} ·{' '}
                    {isLocked ? 'Control Locked by Owner' : 'Robot Active'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-200">
                    {isLocked
                      ? 'Remote commands are paused while Control Lock is active.'
                      : `Listening for your CTRL website commands · Synced apps: ${apps.length} · Last ping: ${lastHeartbeat}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleWakeLock}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    wakeLockActive
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/15 bg-[#050B14] text-slate-300'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{wakeLockActive ? 'Awake ON' : 'Keep Awake'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelfDisconnect()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>

            {!isDeviceOnline && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-amber-200">
                    Offline Mode Active · Saved apps &amp; local actions ready
                  </p>
                  <p className="text-[11px] text-amber-100/90 mt-0.5">
                    Your device stays paired offline. Any apps you add or chat
                    messages you send are queued locally (
                    {offlineMsgQueue.length} queued message
                    {offlineMsgQueue.length === 1 ? '' : 's'}) and auto-sync
                    once internet reconnects.
                  </p>
                </div>
              </div>
            )}

            {/* Quick Local Device Controls (Work Offline & Online) */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={startSiren}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>Test Siren</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlashActive(true);
                  window.setTimeout(() => setFlashActive(false), 3500);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-amber-400/40 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                <span>Flash Screen</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator.vibrate === 'function') {
                    navigator.vibrate([220, 80, 220]);
                    setRobotStatusBanner('Executed local vibration test.');
                  } else {
                    setRobotStatusBanner('Vibration is not supported on this device/browser.');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#7B61FF]/40 cursor-pointer"
              >
                <Vibrate className="h-3.5 w-3.5 text-[#7B61FF]" />
                <span>Vibrate</span>
              </button>
            </div>

            {sirenActive && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-rose-200">
                  <Volume2 className="h-5 w-5 animate-bounce" />
                  <span className="text-sm font-semibold">
                    CTRL Find-My-Phone Siren Active
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopSiren}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>Stop Siren</span>
                </button>
              </div>
            )}

            {pendingAppLaunch && (
              <div className="rounded-xl border border-[#00E5FF]/45 bg-[#00E5FF]/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-[#00E5FF]">
                    REMOTE APP LAUNCH REQUEST
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    Open {pendingAppLaunch.title} ({pendingAppLaunch.payload})?
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingAppLaunch(null)}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = pendingAppLaunch.payload;
                      setPendingAppLaunch(null);
                      launchAppUri(target);
                    }}
                    className="rounded-lg bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] cursor-pointer"
                  >
                    Launch App Now
                  </button>
                </div>
              </div>
            )}

            {robotStatusBanner && (
              <p
                className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] px-3.5 py-2.5 text-xs font-mono text-[#00E5FF]"
                role="status"
              >
                {robotStatusBanner}
              </p>
            )}

            {/* Anti-Hijack Strict Confirmation Toggle */}
            <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  {strictConfirm ? (
                    <Lock className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 text-amber-300" />
                  )}
                  <span>Strict App-Launch Confirmation</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  When ON, remote app launches show a 1-tap prompt here before
                  opening external apps on your phone.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleStrictConfirm}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0 ${
                  strictConfirm
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-500/20 border border-amber-500/40 text-amber-200'
                }`}
              >
                {strictConfirm ? 'Protected ON' : 'Auto Open'}
              </button>
            </div>

            {/* Synced Mobile Apps List */}
            <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <AppWindow
                    className="h-4 w-4 text-[#00E5FF]"
                    aria-hidden="true"
                  />
                  <span>Synced Mobile Apps ({apps.length})</span>
                </h2>
                <span className="text-[11px] text-slate-400">
                  User-managed shortcuts only
                </span>
              </div>

              <form
                onSubmit={handleAddCustomApp}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2"
              >
                <input
                  type="text"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  placeholder="App name (e.g. PayPal, VLC)"
                  aria-label="Custom app name"
                  className="sm:col-span-4 rounded-lg bg-[#050B14] border border-white/10 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <input
                  type="text"
                  value={newAppUri}
                  onChange={(e) => setNewAppUri(e.target.value)}
                  placeholder="https://... or whatsapp:// / tel:"
                  aria-label="App launch URI"
                  className="sm:col-span-5 rounded-lg bg-[#050B14] border border-white/10 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <select
                  value={newAppCat}
                  onChange={(e) =>
                    setNewAppCat(e.target.value as MobileAppCategory)
                  }
                  aria-label="App category"
                  className="sm:col-span-2 rounded-lg bg-[#050B14] border border-white/10 px-2 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="Utility">Utility</option>
                  <option value="Social">Social</option>
                  <option value="Media">Media</option>
                  <option value="Communication">Comm</option>
                  <option value="Browser">Browser</option>
                  <option value="Custom">Custom</option>
                </select>
                <button
                  type="submit"
                  aria-label="Add app to mobile robot list"
                  className="sm:col-span-1 flex items-center justify-center rounded-lg bg-[#00E5FF] py-1.5 text-[#050B14] font-semibold cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>

              {appsSyncMsg && (
                <p className="text-[11px] font-mono text-emerald-300">
                  {appsSyncMsg}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                {apps.map((app) => (
                  <div
                    key={app.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#050B14] px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">
                        {app.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 truncate">
                        {app.category}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveApp(app.id)}
                      aria-label={`Remove ${app.name}`}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Sync Chat Message / Notification to CTRL Dashboard */}
            <div className="rounded-xl border border-emerald-500/30 bg-[#07101F] p-4 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>Sync Chat / WhatsApp Message to CTRL</span>
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Send any WhatsApp, Telegram, or SMS message from this phone
                  straight to your CTRL dashboard&apos;s live Chat Sync inbox.
                </p>
              </div>
              <form onSubmit={(e) => void handleSyncChatMessage(e)} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={syncApp}
                    onChange={(e) =>
                      setSyncApp(
                        e.target.value as 'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'custom'
                      )
                    }
                    aria-label="App channel"
                    className="rounded-lg bg-[#050B14] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="telegram">Telegram</option>
                    <option value="sms">SMS</option>
                    <option value="instagram">Instagram</option>
                    <option value="email">Email</option>
                    <option value="custom">Other App</option>
                  </select>
                  <input
                    type="text"
                    value={syncSender}
                    onChange={(e) => setSyncSender(e.target.value)}
                    placeholder="Sender name (e.g. Ali)"
                    aria-label="Sender name"
                    className="rounded-lg bg-[#050B14] border border-white/10 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={syncContact}
                    onChange={(e) => setSyncContact(e.target.value)}
                    placeholder="+923001234567 or @user"
                    aria-label="Phone or handle"
                    className="rounded-lg bg-[#050B14] border border-white/10 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={syncText}
                    onChange={(e) => setSyncText(e.target.value)}
                    placeholder="Paste or type message to sync to CTRL..."
                    aria-label="Message text to sync"
                    className="flex-1 min-w-0 rounded-lg bg-[#050B14] border border-white/10 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={syncBusy || !syncText.trim() || !syncMsgConsent}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#050B14] disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{syncBusy ? 'Syncing...' : 'Sync'}</span>
                  </button>
                </div>
                <ConsentCheckbox
                  id="enroll-sync-msg-consent"
                  checked={syncMsgConsent}
                  onChange={setSyncMsgConsent}
                  accent="emerald"
                  compact
                  title="User Permission (Required):"
                  description="I am manually choosing to send this message to my own CTRL workspace."
                />
                {syncChatStatus && (
                  <p className="text-[11px] font-mono text-emerald-300">{syncChatStatus}</p>
                )}
              </form>
            </div>

            {/* Incoming Commands Feed */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                  <span>Incoming Website Commands</span>
                </h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {receivedCommands.length} executed
                </span>
              </div>

              {receivedCommands.length === 0 ? (
                <div className="rounded-xl border border-white/8 bg-[#07101F] p-5 text-center text-xs text-slate-400">
                  Mobile Robot armed and ready. Trigger any app launch, alert,
                  siren, or GPS ping from your CTRL website dashboard.
                </div>
              ) : (
                <ul className="space-y-2.5 max-h-64 overflow-y-auto">
                  {receivedCommands.map((cmd) => (
                    <li
                      key={cmd.id}
                      className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-[#00E5FF]">
                          {cmd.title} ({cmd.type})
                        </span>
                        <time className="text-slate-500 tabular-nums">
                          {new Date(cmd.createdAt).toLocaleTimeString()}
                        </time>
                      </div>

                      <p className="text-sm text-white break-words">
                        {cmd.payload}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        {cmd.type === 'launch-app' &&
                          isSafeAppUri(cmd.payload) && (
                            <button
                              type="button"
                              onClick={() => launchAppUri(cmd.payload)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#050B14] cursor-pointer"
                            >
                              <AppWindow className="h-3.5 w-3.5" />
                              <span>Launch App</span>
                            </button>
                          )}

                        {cmd.type === 'open-url' &&
                          isSafeHttpUrl(cmd.payload) && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewCmdId((prev) =>
                                  prev === cmd.id ? null : cmd.id
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#050B14] cursor-pointer"
                            >
                              <ExternalLink
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>
                                {previewCmdId === cmd.id
                                  ? 'Hide View'
                                  : 'Open Inside View'}
                              </span>
                            </button>
                          )}

                        {cmd.type === 'request-location' && (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                            <MapPin className="h-3.5 w-3.5" />
                            <span>GPS Status Reported</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyPayload(cmd.id, cmd.payload)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                        >
                          {copiedId === cmd.id ? (
                            <Check
                              className="h-3.5 w-3.5 text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {copiedId === cmd.id ? 'Copied' : 'Copy'}
                          </span>
                        </button>
                      </div>

                      {cmd.type === 'open-url' &&
                        previewCmdId === cmd.id &&
                        isSafeHttpUrl(cmd.payload) && (
                          <div className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-[#050B14]">
                            <iframe
                              title={cmd.title || 'CTRL Link Preview'}
                              src={cmd.payload}
                              sandbox="allow-scripts allow-forms"
                              referrerPolicy="no-referrer"
                              className="h-60 w-full bg-white"
                            />
                          </div>
                        )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleSelfDisconnect()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer"
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              <span>Disconnect This Device</span>
            </button>
          </div>
        ) : (
          /* 2FA PIN & CONSENT PAIRING FORM */
          <form onSubmit={handleApproveEnroll} className="space-y-4">
            <div className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#00E5FF]">
                <span>Pairing Request: {inviteInfo?.label}</span>
                <span>Owner: {inviteInfo?.ownerName}</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                Pair this mobile phone or device to your CTRL account. Once
                connected, your synced apps list and live device actions are
                controllable strictly by your own verified account.
              </p>
            </div>

            {inviteInfo?.requiresPin && (
              <div>
                <label
                  htmlFor="pair-pin-input"
                  className="block text-xs font-medium text-[#00E5FF] mb-1"
                >
                  6-Digit Verification PIN (From Your CTRL Dashboard)
                </label>
                <input
                  id="pair-pin-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={pairingPin}
                  onChange={(e) => {
                    setPairingPin(e.target.value.replace(/\D/g, ''));
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="Enter 6-digit PIN..."
                  className="w-full rounded-xl bg-[#07101F] border border-[#00E5FF]/40 px-4 py-2.5 font-mono text-base tracking-[0.3em] text-white outline-none focus:border-[#00E5FF]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="enroll-device-name"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Device Name
                </label>
                <input
                  id="enroll-device-name"
                  type="text"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  placeholder="e.g. My Galaxy Phone"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="enroll-owner-name"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Your Name
                </label>
                <input
                  id="enroll-owner-name"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder={inviteInfo?.ownerName || 'Device Owner'}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">
                Device Type
              </span>
              <div className="grid grid-cols-4 gap-2">
                {(['Mobile', 'Laptop', 'Desktop', 'Server'] as DeviceKind[]).map(
                  (k) => {
                    const Icon =
                      k === 'Mobile'
                        ? Smartphone
                        : k === 'Laptop'
                          ? Laptop
                          : k === 'Server'
                            ? Server
                            : Monitor;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKind(k)}
                        className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                          kind === k
                            ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                            : 'border-white/10 bg-[#07101F] text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        <span>{k}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <ConsentCheckbox
                id="enroll-permission-check"
                checked={permissionChecked}
                onChange={(next) => {
                  setPermissionChecked(next);
                  if (submitError) setSubmitError('');
                }}
                title="User Device Permission (Required):"
                description="I confirm I own or have explicit permission to pair this device to my CTRL account and manage its user-selected app shortcuts."
              />

              <ConsentCheckbox
                id="enroll-agreement-check"
                checked={agreementChecked}
                onChange={(next) => {
                  setAgreementChecked(next);
                  if (submitError) setSubmitError('');
                }}
                title="User Agreement (Required):"
                description="I agree to the CTRL Terms of Service and Privacy Policy and understand I can disconnect this device anytime."
              />
            </div>

            {submitError && (
              <p className="text-xs text-rose-400" role="alert">
                {submitError}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={onExitEnroll}
                className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Decline
              </button>
              <button
                type="submit"
                disabled={submitting || !permissionChecked || !agreementChecked}
                className="flex-1 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer"
              >
                {submitting ? 'Pairing...' : 'Verify PIN & Pair Device'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

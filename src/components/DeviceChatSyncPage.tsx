import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MessageSquare,
  Smartphone,
  Send,
  Plus,
  Search,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  Trash2,
  KeyRound,
  Settings2,
  ArrowLeft,
  AppWindow,
  CheckCircle2,
  AlertCircle,
  Radio,
  Link2,
  ShieldCheck,
  X,
  Power,
} from 'lucide-react';
import { apiFetch, getApiBaseUrl, readApiJson } from '../utils/api';
import type {
  ChatBridgeConfigSummary,
  ChatDeliveryChannel,
  PairedDeviceRecord,
  SyncedAppChannel,
  SyncedChatThread,
} from '../types';

interface DeviceChatSyncPageProps {
  deviceRefreshNonce: number;
  chatRefreshNonce: number;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onAuditEvent?: (action: string, detail: string) => void;
  onGoToMobilePairing?: () => void;
  initialAppFilter?: SyncedAppChannel | 'all';
}

const APP_META: Record<
  SyncedAppChannel,
  { label: string; badgeClass: string; placeholder: string }
> = {
  whatsapp: {
    label: 'WhatsApp',
    badgeClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
    placeholder: '+923001234567',
  },
  telegram: {
    label: 'Telegram',
    badgeClass: 'text-sky-300 bg-sky-500/15 border-sky-500/35',
    placeholder: '@username or phone',
  },
  sms: {
    label: 'SMS',
    badgeClass: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35',
    placeholder: '+923001234567',
  },
  instagram: {
    label: 'Instagram',
    badgeClass: 'text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-500/35',
    placeholder: '@handle',
  },
  email: {
    label: 'Email',
    badgeClass: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
    placeholder: 'name@example.com',
  },
  slack: {
    label: 'Slack',
    badgeClass: 'text-violet-300 bg-violet-500/15 border-violet-500/35',
    placeholder: '#channel or @user',
  },
  custom: {
    label: 'Mobile App',
    badgeClass: 'text-slate-300 bg-slate-500/15 border-slate-500/35',
    placeholder: 'Phone or handle',
  },
};

function isSafeExternalLink(url: string): boolean {
  return /^(https?:|sms:|tel:|mailto:|whatsapp:|tg:)/i.test(url.trim());
}

export const DeviceChatSyncPage: React.FC<DeviceChatSyncPageProps> = ({
  deviceRefreshNonce,
  chatRefreshNonce,
  getAuthHeaders,
  onAuditEvent,
  onGoToMobilePairing,
  initialAppFilter = 'all',
}) => {
  const [devices, setDevices] = useState<PairedDeviceRecord[]>([]);
  const [threads, setThreads] = useState<SyncedChatThread[]>([]);
  const [config, setConfig] = useState<ChatBridgeConfigSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters & Selection
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('all');
  const [appFilter, setAppFilter] = useState<SyncedAppChannel | 'all'>(initialAppFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  // New Conversation Form
  const [showNewChat, setShowNewChat] = useState(false);
  const [newApp, setNewApp] = useState<SyncedAppChannel>('whatsapp');
  const [newCustomLabel, setNewCustomLabel] = useState('');
  const [newName, setNewName] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [newDeviceId, setNewDeviceId] = useState('');
  const [creatingThread, setCreatingThread] = useState(false);

  // Composer State
  const [draftText, setDraftText] = useState('');
  const [deliveryChannel, setDeliveryChannel] =
    useState<ChatDeliveryChannel>('device-relay');
  const [sending, setSending] = useState(false);
  const [lastDeepLink, setLastDeepLink] = useState<string | null>(null);

  // Bridge Setup Panel State
  const [showSetup, setShowSetup] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Mandatory Consent Gate State (unchecked by default)
  const [permissionTick, setPermissionTick] = useState(false);
  const [agreementTick, setAgreementTick] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const consentAccepted = Boolean(config?.consentAccepted);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3200);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const [chatRes, devRes] = await Promise.all([
        apiFetch('/api/chat-bridge/state', { headers }),
        apiFetch('/api/my-devices', { headers }),
      ]);

      const chatData = await readApiJson<{
        threads?: SyncedChatThread[];
        config?: ChatBridgeConfigSummary;
      }>(chatRes);
      const devData = await readApiJson<{ devices?: PairedDeviceRecord[] }>(devRes);

      if (chatRes.ok && chatData.ok) {
        const nextThreads = Array.isArray(chatData.threads) ? chatData.threads : [];
        setThreads(nextThreads);
        if (chatData.config) setConfig(chatData.config);
        setError('');
        setSelectedThreadId((prev) => {
          if (prev && nextThreads.some((t) => t.id === prev)) return prev;
          return nextThreads[0]?.id ?? null;
        });
      } else if (chatData.error) {
        setError(chatData.error);
      }

      if (devRes.ok && devData.ok && Array.isArray(devData.devices)) {
        setDevices(devData.devices);
        setNewDeviceId((prev) => {
          if (prev && devData.devices!.some((d) => d.id === prev)) return prev;
          return devData.devices![0]?.id ?? '';
        });
      }
    } catch {
      setError('Unable to reach CTRL server. Check connection or Worker deployment.');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, deviceRefreshNonce, chatRefreshNonce]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (selectedDeviceId !== 'all' && t.deviceId && t.deviceId !== selectedDeviceId) {
        return false;
      }
      if (appFilter !== 'all' && t.app !== appFilter) return false;
      if (!q) return true;
      return (
        t.contactName.toLowerCase().includes(q) ||
        t.contactHandle.toLowerCase().includes(q) ||
        t.appLabel.toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q)
      );
    });
  }, [threads, selectedDeviceId, appFilter, searchQuery]);

  const syncedAppsForDevice = useMemo(() => {
    const targetDevices =
      selectedDeviceId === 'all'
        ? devices
        : devices.filter((d) => d.id === selectedDeviceId);
    const seen = new Set<string>();
    const list: { deviceId: string; deviceName: string; id: string; name: string; uri: string; category: string }[] = [];
    for (const dev of targetDevices) {
      for (const app of dev.apps || []) {
        const key = `${dev.id}:${app.name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          deviceId: dev.id,
          deviceName: dev.deviceName,
          id: app.id,
          name: app.name,
          uri: app.packageOrUri,
          category: app.category,
        });
      }
    }
    return list.slice(0, 12);
  }, [devices, selectedDeviceId]);

  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0),
    [threads]
  );

  const handleSelectThread = async (thread: SyncedChatThread) => {
    setSelectedThreadId(thread.id);
    setMobileShowChat(true);
    setLastDeepLink(null);
    if (thread.unreadCount > 0) {
      setThreads((prev) =>
        prev.map((t) => (t.id === thread.id ? { ...t, unreadCount: 0 } : t))
      );
      try {
        const headers = await getAuthHeaders();
        await apiFetch(`/api/chat-bridge/threads/${encodeURIComponent(thread.id)}/read`, {
          method: 'POST',
          headers,
        });
      } catch {
        // Ignore read receipt error
      }
    }
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() && !newHandle.trim()) {
      setError('Enter a contact name or phone number/handle.');
      return;
    }
    setCreatingThread(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/chat-bridge/threads', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app: newApp,
          appLabel: newApp === 'custom' ? newCustomLabel.trim() || 'Mobile App' : undefined,
          contactName: newName.trim(),
          contactHandle: newHandle.trim(),
          deviceId: newDeviceId || undefined,
        }),
      });
      const data = await readApiJson<{ thread?: SyncedChatThread }>(res);
      if (!res.ok || !data.ok || !data.thread) {
        setError(data.error || 'Could not create conversation.');
        return;
      }
      const created = data.thread;
      setThreads((prev) => {
        const without = prev.filter((t) => t.id !== created.id);
        return [created, ...without];
      });
      setSelectedThreadId(created.id);
      setMobileShowChat(true);
      setShowNewChat(false);
      setNewName('');
      setNewHandle('');
      setNewCustomLabel('');
      onAuditEvent?.('Started synced app chat', `${created.appLabel}: ${created.contactName}`);
    } catch {
      setError('Network error creating conversation.');
    } finally {
      setCreatingThread(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent, overrideChannel?: ChatDeliveryChannel) => {
    e.preventDefault();
    if (!activeThread || !draftText.trim() || sending) return;
    const textToSend = draftText.trim();
    const channelToUse = overrideChannel || deliveryChannel;
    setSending(true);
    setError('');
    setLastDeepLink(null);

    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch(
        `/api/chat-bridge/threads/${encodeURIComponent(activeThread.id)}/send`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: textToSend,
            channel: channelToUse,
            deviceId:
              selectedDeviceId !== 'all'
                ? selectedDeviceId
                : activeThread.deviceId || devices[0]?.id,
          }),
        }
      );
      const data = await readApiJson<{
        thread?: SyncedChatThread;
        deepLink?: string;
        errorDetail?: string;
      }>(res);
      if (!res.ok || !data.ok || !data.thread) {
        setError(data.error || 'Could not send message.');
        return;
      }
      setThreads((prev) => {
        const rest = prev.filter((t) => t.id !== data.thread!.id);
        return [data.thread!, ...rest];
      });
      setDraftText('');
      if (data.deepLink && isSafeExternalLink(data.deepLink)) {
        setLastDeepLink(data.deepLink);
        if (channelToUse === 'direct-link') {
          window.open(data.deepLink, '_blank', 'noopener,noreferrer');
        }
      }
      if (data.errorDetail) {
        setError(data.errorDetail);
      } else if (channelToUse === 'whatsapp-cloud-api') {
        flashNotice('Message sent via WhatsApp Business Cloud API.');
      } else if (channelToUse === 'direct-link') {
        flashNotice('Opening official app chat link...');
      } else {
        flashNotice('Pushed message to your paired phone — tap Open on phone to send!');
      }
      onAuditEvent?.(
        `App chat message (${activeThread.appLabel})`,
        `To ${activeThread.contactName} via ${channelToUse}`
      );
    } catch {
      setError('Network error sending message.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteThread = async (thread: SyncedChatThread) => {
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch(
        `/api/chat-bridge/threads/${encodeURIComponent(thread.id)}`,
        { method: 'DELETE', headers }
      );
      if (res.ok) {
        setThreads((prev) => prev.filter((t) => t.id !== thread.id));
        if (selectedThreadId === thread.id) {
          setSelectedThreadId(null);
          setMobileShowChat(false);
        }
        flashNotice('Conversation deleted.');
      }
    } catch {
      // Ignore
    }
  };

  const handleLaunchDeviceApp = async (deviceId: string, name: string, uri: string) => {
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch(
        `/api/my-devices/${encodeURIComponent(deviceId)}/command`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'launch-app', title: name, payload: uri }),
        }
      );
      const data = await readApiJson<Record<string, unknown>>(res);
      if (res.ok && data.ok) {
        flashNotice(`Launch command sent for ${name}.`);
      } else {
        setError(String(data.error || 'Could not launch app on phone.'));
      }
    } catch {
      setError('Network error launching app.');
    }
  };

  const handleRotateBridgeToken = async () => {
    setRotatingToken(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/chat-bridge/token/rotate', {
        method: 'POST',
        headers,
      });
      const data = await readApiJson<{
        bridgeToken?: string;
        createdAt?: string;
        androidBridgePath?: string;
      }>(res);
      if (res.ok && data.ok && data.bridgeToken) {
        setRevealedToken(data.bridgeToken);
        setConfig((prev) =>
          prev
            ? {
                ...prev,
                hasBridgeToken: true,
                bridgeTokenCreatedAt: data.createdAt,
                androidBridgePath: data.androidBridgePath || prev.androidBridgePath,
              }
            : prev
        );
        flashNotice('New Webhook Token generated. Copy it now — shown only once!');
        onAuditEvent?.('Rotated Inbound Webhook token', 'App & Chat Sync');
      } else {
        setError(data.error || 'Could not generate Webhook Token.');
      }
    } catch {
      setError('Network error generating Webhook Token.');
    } finally {
      setRotatingToken(false);
    }
  };

  const handleAcceptConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissionTick || !agreementTick) {
      setError('Please tick both the User Permission and User Agreement checkboxes to enable messaging sync.');
      return;
    }
    setSavingConsent(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/chat-bridge/consent', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          permissionAccepted: true,
          agreementAccepted: true,
        }),
      });
      const data = await readApiJson<{
        consentAccepted?: boolean;
        permissionAcceptedAt?: string;
        agreementAcceptedAt?: string;
      }>(res);
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not save consent preferences.');
        return;
      }
      setConfig((prev) =>
        prev
          ? {
              ...prev,
              consentAccepted: true,
              permissionAcceptedAt: data.permissionAcceptedAt,
              agreementAcceptedAt: data.agreementAcceptedAt,
            }
          : prev
      );
      flashNotice('User Permission and Agreement confirmed. Sync features are now enabled.');
      onAuditEvent?.('Accepted App & Chat Sync consent', 'Owner authorization verified');
    } catch {
      setError('Network error saving consent preferences.');
    } finally {
      setSavingConsent(false);
    }
  };

  const handleDisconnectBridge = async () => {
    setDisconnecting(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/chat-bridge/disconnect', {
        method: 'POST',
        headers,
      });
      const data = await readApiJson<Record<string, unknown>>(res);
      if (!res.ok || !data.ok) {
        setError(String(data.error || 'Could not disconnect messaging sync.'));
        return;
      }
      setConfig((prev) =>
        prev
          ? {
              ...prev,
              consentAccepted: false,
              hasBridgeToken: false,
              bridgeTokenCreatedAt: undefined,
              permissionAcceptedAt: undefined,
              agreementAcceptedAt: undefined,
            }
          : prev
      );
      setRevealedToken(null);
      setShowSetup(false);
      setShowNewChat(false);
      setPermissionTick(false);
      setAgreementTick(false);
      flashNotice('Messaging sync disconnected and webhook token revoked.');
      onAuditEvent?.('Disconnected App & Chat Sync', 'Webhook token revoked & consent reset');
    } catch {
      setError('Network error disconnecting messaging sync.');
    } finally {
      setDisconnecting(false);
    }
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore
    }
  };

  const apiOrigin = getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '');
  const bridgeUrl = config ? `${apiOrigin}${config.androidBridgePath}` : '';
  const waWebhookUrl = config ? `${apiOrigin}${config.whatsappWebhookPath}` : '';
  const samplePayload = JSON.stringify(
    {
      app: 'whatsapp',
      sender: 'Sender Name',
      contact: '+923001234567',
      text: 'Hello from my authorized webhook integration',
      deviceName: devices[0]?.deviceName || 'My Companion Device',
    },
    null,
    2
  );

  return (
    <div className="space-y-5">
      {/* Top Status & Controls Header */}
      <section className="ctrl-glass rounded-2xl p-4 sm:p-5 border border-[#00E5FF]/25 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white flex flex-wrap items-center gap-2">
                <span>Connected Apps &amp; Chat Sync</span>
                {totalUnread > 0 && (
                  <span className="rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[11px] font-mono text-emerald-300 tabular-nums">
                    {totalUnread} unread
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                Manage conversations across your own authorized messaging
                channels (WhatsApp Business Cloud API, SMS, Telegram, Email)
                and paired companion devices from one workspace inbox.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              aria-label="Filter by connected device"
              className="rounded-xl bg-[#07101F] border border-white/12 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
            >
              <option value="all">All Devices ({devices.length})</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.deviceName} {d.isOnline ? '●' : '○'}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!consentAccepted}
              onClick={() => setShowSetup((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors disabled:opacity-45 ${
                showSetup
                  ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-white/12 bg-[#07101F] text-slate-200 hover:border-[#00E5FF]/40'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Integration Setup</span>
            </button>

            <button
              type="button"
              disabled={!consentAccepted}
              onClick={() => {
                setShowNewChat((v) => !v);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Chat</span>
            </button>

            {consentAccepted && (
              <button
                type="button"
                disabled={disconnecting}
                onClick={() => void handleDisconnectBridge()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{disconnecting ? 'Disconnecting...' : 'Disconnect Sync'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh chats and devices"
              className="inline-flex items-center justify-center rounded-xl border border-white/12 bg-[#07101F] p-1.5 text-slate-300 hover:border-[#00E5FF]/40 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Synced Mobile Apps Quick Launcher Strip */}
        {syncedAppsForDevice.length > 0 && (
          <div className="border-t border-white/8 pt-3 space-y-2">
            <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
              <AppWindow className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>Synced Apps from Connected Devices (click to launch on mobile)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {syncedAppsForDevice.map((item) => (
                <button
                  key={`${item.deviceId}-${item.id}`}
                  type="button"
                  onClick={() => void handleLaunchDeviceApp(item.deviceId, item.name, item.uri)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#050B14] px-2.5 py-1 text-xs text-slate-200 hover:border-[#00E5FF]/45 hover:text-[#00E5FF] transition-colors cursor-pointer"
                >
                  <Smartphone className="h-3 w-3 text-[#00E5FF]" />
                  <span>{item.name}</span>
                  <span className="text-[10px] text-slate-500">· {item.deviceName}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {devices.length === 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-100">
            <span>
              No companion device is paired yet. Pair your own device to launch
              user-selected shortcuts and relay messages directly.
            </span>
            {onGoToMobilePairing && (
              <button
                type="button"
                onClick={onGoToMobilePairing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-1.5 font-semibold text-[#050B14] cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Pair Device</span>
              </button>
            )}
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
            className="text-rose-200 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Mandatory Owner Permission & Agreement Gate */}
      {!loading && !consentAccepted && (
        <form
          onSubmit={(e) => void handleAcceptConsent(e)}
          className="ctrl-glass rounded-2xl p-6 border border-[#00E5FF]/35 space-y-4"
        >
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-6 w-6 text-[#00E5FF] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Required Authorization Before Enabling App &amp; Messaging Sync
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                For privacy and compliance, both checkboxes below must be
                confirmed before creating conversations, sending messages, or
                generating an authenticated webhook token.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#050B14] p-3.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={permissionTick}
                onChange={(e) => {
                  setPermissionTick(e.target.checked);
                  if (error) setError('');
                }}
                className="mt-0.5 h-4 w-4 accent-[#00E5FF] shrink-0"
              />
              <span>
                <strong className="text-white">User Permission (Required):</strong>{' '}
                I confirm that any phone, messaging account, or webhook I link
                belongs to me or is used with explicit owner permission.
              </span>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#050B14] p-3.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={agreementTick}
                onChange={(e) => {
                  setAgreementTick(e.target.checked);
                  if (error) setError('');
                }}
                className="mt-0.5 h-4 w-4 accent-[#00E5FF] shrink-0"
              />
              <span>
                <strong className="text-white">User Agreement (Required):</strong>{' '}
                I accept the CTRL Terms of Service and Privacy Policy and agree
                to comply with all messaging platform policies (including Meta
                WhatsApp Cloud API rules).
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingConsent || !permissionTick || !agreementTick}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{savingConsent ? 'Saving...' : 'Accept & Enable Messaging Sync'}</span>
          </button>
        </form>
      )}

      {/* Authorized Integration Setup Drawer */}
      {consentAccepted && showSetup && (
        <section className="ctrl-glass rounded-2xl p-5 border border-[#7B61FF]/35 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#00E5FF]" />
                <span>Authorized Messaging Integrations</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Connect only official APIs and authenticated webhooks that you
                own and authorize for your CTRL workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSetup(false)}
              aria-label="Close setup panel"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Authenticated Inbound Webhook API */}
            <div className="rounded-xl border border-emerald-500/30 bg-[#050B14] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  <span>1. Authenticated Inbound Webhook API</span>
                </p>
                <span className="text-[10px] font-mono text-slate-400">
                  {config?.hasBridgeToken ? 'Token Active' : 'Not Generated'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Send structured JSON messages from your own authorized apps,
                support desks, or automation workflows to this account-scoped
                HTTPS endpoint using your private webhook token.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={rotatingToken}
                  onClick={() => void handleRotateBridgeToken()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {rotatingToken
                      ? 'Generating...'
                      : config?.hasBridgeToken
                        ? 'Rotate Webhook Token'
                        : 'Generate Webhook Token'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={disconnecting}
                  onClick={() => void handleDisconnectBridge()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{disconnecting ? 'Disconnecting...' : 'Disconnect & Revoke Token'}</span>
                </button>
              </div>

              {revealedToken && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-1.5">
                  <p className="text-[10px] font-medium text-amber-200">
                    Copy this token now (shown only once for security):
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate font-mono text-[11px] text-white">
                      {revealedToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText('token', revealedToken)}
                      className="text-[#00E5FF] cursor-pointer shrink-0"
                      aria-label="Copy bridge token"
                    >
                      {copiedKey === 'token' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {bridgeUrl && (
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400">
                    POST Webhook URL (Header: <code className="text-[#00E5FF]">X-CTRL-Bridge-Token</code>)
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#07101F] px-2.5 py-1.5">
                    <code className="flex-1 truncate font-mono text-[11px] text-slate-200">
                      {bridgeUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText('bridge-url', bridgeUrl)}
                      className="text-[#00E5FF] cursor-pointer shrink-0"
                      aria-label="Copy webhook URL"
                    >
                      {copiedKey === 'bridge-url' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">JSON Body Template</span>
                  <button
                    type="button"
                    onClick={() => void copyText('json', samplePayload)}
                    className="text-[10px] text-[#00E5FF] hover:underline cursor-pointer"
                  >
                    {copiedKey === 'json' ? 'Copied!' : 'Copy JSON'}
                  </button>
                </div>
                <pre className="rounded-lg border border-white/8 bg-[#07101F] p-2.5 font-mono text-[10px] text-slate-300 overflow-x-auto">
                  {samplePayload}
                </pre>
              </div>
            </div>

            {/* Official WhatsApp Business Cloud API + Companion Relay */}
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#050B14] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-white flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#00E5FF]" />
                  <span>2. Owner-Initiated Companion Relay</span>
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Sending via <strong>Push to Paired Phone</strong> queues an
                  official app link on your own paired device. You review and
                  confirm before opening the app.
                </p>
              </div>

              <div className="rounded-xl border border-[#7B61FF]/30 bg-[#050B14] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#C4B5FD]">
                    3. Official Meta WhatsApp Business Cloud API
                  </p>
                  <span
                    className={`text-[10px] font-mono ${
                      config?.whatsappCloudConfigured
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {config?.whatsappCloudConfigured ? 'Connected' : 'Optional · Not Set'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  For official 2-way WhatsApp Business Cloud API messaging, set{' '}
                  <code className="text-slate-200">WHATSAPP_ACCESS_TOKEN</code>,{' '}
                  <code className="text-slate-200">WHATSAPP_PHONE_NUMBER_ID</code>, and{' '}
                  <code className="text-slate-200">WHATSAPP_WEBHOOK_VERIFY_TOKEN</code>{' '}
                  in your server or Worker environment secrets.
                </p>
                {waWebhookUrl && (
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#07101F] px-2.5 py-1.5">
                    <code className="flex-1 truncate font-mono text-[11px] text-slate-200">
                      {waWebhookUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText('wa-url', waWebhookUrl)}
                      className="text-[#00E5FF] cursor-pointer shrink-0"
                      aria-label="Copy WhatsApp webhook URL"
                    >
                      {copiedKey === 'wa-url' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* New Chat Form */}
      {consentAccepted && showNewChat && (
        <form
          onSubmit={(e) => void handleCreateThread(e)}
          className="ctrl-glass rounded-2xl p-4 sm:p-5 border border-[#00E5FF]/35 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label htmlFor="new-chat-app" className="block text-xs text-slate-400 mb-1">
              App
            </label>
            <select
              id="new-chat-app"
              value={newApp}
              onChange={(e) => setNewApp(e.target.value as SyncedAppChannel)}
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
              <option value="sms">SMS</option>
              <option value="instagram">Instagram</option>
              <option value="email">Email</option>
              <option value="slack">Slack</option>
              <option value="custom">Custom App</option>
            </select>
          </div>

          {newApp === 'custom' && (
            <div className="sm:col-span-2">
              <label htmlFor="new-chat-custom" className="block text-xs text-slate-400 mb-1">
                App Label
              </label>
              <input
                id="new-chat-custom"
                type="text"
                value={newCustomLabel}
                onChange={(e) => setNewCustomLabel(e.target.value)}
                placeholder="Signal, Viber..."
                className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
              />
            </div>
          )}

          <div className={newApp === 'custom' ? 'sm:col-span-3' : 'sm:col-span-3'}>
            <label htmlFor="new-chat-name" className="block text-xs text-slate-400 mb-1">
              Contact Name
            </label>
            <input
              id="new-chat-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Ali Raza"
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>

          <div className={newApp === 'custom' ? 'sm:col-span-3' : 'sm:col-span-3'}>
            <label htmlFor="new-chat-handle" className="block text-xs text-slate-400 mb-1">
              Phone / Handle
            </label>
            <input
              id="new-chat-handle"
              type="text"
              value={newHandle}
              onChange={(e) => setNewHandle(e.target.value)}
              placeholder={APP_META[newApp].placeholder}
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>

          <div className={newApp === 'custom' ? 'sm:col-span-2' : 'sm:col-span-2'}>
            <label htmlFor="new-chat-dev" className="block text-xs text-slate-400 mb-1">
              Device
            </label>
            <select
              id="new-chat-dev"
              value={newDeviceId}
              onChange={(e) => setNewDeviceId(e.target.value)}
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
            >
              <option value="">Any Device</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.deviceName}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 flex gap-2">
            <button
              type="submit"
              disabled={creatingThread}
              className="flex-1 rounded-xl bg-[#00E5FF] px-3 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {creatingThread ? 'Saving...' : 'Start Chat'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewChat(false)}
              aria-label="Cancel new chat"
              className="rounded-xl border border-white/12 px-2.5 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Main Split Chat Workspace */}
      {consentAccepted && (
      <div className="ctrl-glass rounded-2xl border border-white/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
        {/* Left Sidebar: Filters + Threads */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/8 flex flex-col bg-[#07101F]/60 ${
            mobileShowChat ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 space-y-2.5 border-b border-white/8">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search contacts or messages..."
                aria-label="Search synced conversations"
                className="w-full rounded-xl bg-[#050B14] border border-white/10 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['all', 'whatsapp', 'telegram', 'sms', 'instagram', 'email'] as const).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAppFilter(key)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      appFilter === key
                        ? 'bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/40'
                        : 'bg-[#050B14] text-slate-400 border border-white/8 hover:text-white'
                    }`}
                  >
                    {key === 'all' ? 'All' : APP_META[key].label}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[460px] divide-y divide-white/5">
            {filteredThreads.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <MessageSquare className="h-7 w-7 text-slate-500 mx-auto" />
                <p className="text-xs font-medium text-slate-300">
                  No synced chats yet
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Click <strong>New Chat</strong> to start an authorized
                  conversation or open <strong>Integration Setup</strong> to
                  configure official API webhooks.
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const active = t.id === selectedThreadId;
                const meta = APP_META[t.app] || APP_META.custom;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void handleSelectThread(t)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'bg-[#00E5FF]/10 border-l-2 border-[#00E5FF]'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {t.contactName}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0 tabular-nums">
                        {new Date(t.lastMessageAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-slate-400 truncate">
                        {t.lastMessagePreview || 'Conversation ready'}
                      </p>
                      {t.unreadCount > 0 && (
                        <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-[#050B14] shrink-0 tabular-nums">
                          {t.unreadCount}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${meta.badgeClass}`}
                      >
                        {t.appLabel}
                      </span>
                      {t.deviceName && (
                        <span className="text-[10px] text-slate-500 truncate">
                          {t.deviceName}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Active Conversation */}
        <div
          className={`lg:col-span-8 flex flex-col bg-[#050B14]/70 ${
            mobileShowChat ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00E5FF]/10 border border-[#00E5FF]/25 text-[#00E5FF]">
                <MessageSquare className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-white">
                Select or start a synced conversation
              </p>
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                Your authorized WhatsApp Business Cloud API, SMS, Telegram, and
                webhook conversations appear in this inbox. Click{' '}
                <strong>New Chat</strong> to begin.
              </p>
              <button
                type="button"
                onClick={() => setShowNewChat(true)}
                className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
              >
                + Start WhatsApp / App Chat
              </button>
            </div>
          ) : (
            <>
              {/* Active Chat Header */}
              <div className="px-4 py-3 border-b border-white/8 bg-[#07101F]/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    aria-label="Back to chat list"
                    className="lg:hidden rounded-lg border border-white/12 p-1.5 text-slate-300 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white truncate">
                        {activeThread.contactName}
                      </h3>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono shrink-0 ${
                          (APP_META[activeThread.app] || APP_META.custom).badgeClass
                        }`}
                      >
                        {activeThread.appLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate font-mono">
                      {activeThread.contactHandle || 'No handle set'}
                      {activeThread.deviceName ? ` · ${activeThread.deviceName}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleDeleteThread(activeThread)}
                    aria-label="Delete conversation"
                    className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto max-h-[370px] p-4 space-y-3">
                {activeThread.messages.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-10">
                    Conversation ready. Neeche message likh kar{' '}
                    <strong>Send</strong> dabayein.
                  </p>
                ) : (
                  activeThread.messages.map((m) => {
                    const isOut = m.direction === 'outbound';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm space-y-1 ${
                            isOut
                              ? 'bg-gradient-to-r from-[#00E5FF]/20 to-[#7B61FF]/20 border border-[#00E5FF]/35 text-white rounded-br-sm'
                              : 'bg-[#0A1424] border border-white/10 text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          {!isOut && (
                            <p className="text-[10px] font-semibold text-emerald-300">
                              {m.senderName}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {m.text}
                          </p>
                          {m.errorDetail && (
                            <p className="text-[10px] text-rose-300 pt-0.5">
                              {m.errorDetail}
                            </p>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono text-slate-500 px-1">
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span>·</span>
                          <span>
                            {m.deliveryChannel === 'whatsapp-cloud-api'
                              ? 'WA Cloud'
                              : m.deliveryChannel === 'device-relay'
                                ? `Phone Relay (${m.status})`
                                : m.deliveryChannel === 'direct-link'
                                  ? 'App Link'
                                  : `Synced (${m.deviceName || 'Mobile'})`}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {lastDeepLink && isSafeExternalLink(lastDeepLink) && (
                <div className="mx-4 mb-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-200 truncate">
                    Official {activeThread.appLabel} link ready to open directly:
                  </span>
                  <a
                    href={lastDeepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-[#050B14] shrink-0"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Open {activeThread.appLabel}</span>
                  </a>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className="p-3 border-t border-white/8 bg-[#07101F]/80 space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-400 mr-1">Send via:</span>
                  <button
                    type="button"
                    onClick={() => setDeliveryChannel('device-relay')}
                    className={`rounded-lg px-2.5 py-1 border cursor-pointer ${
                      deliveryChannel === 'device-relay'
                        ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    Push to Paired Phone
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryChannel('direct-link')}
                    className={`rounded-lg px-2.5 py-1 border cursor-pointer ${
                      deliveryChannel === 'direct-link'
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    Open {activeThread.appLabel} Link
                  </button>
                  {activeThread.app === 'whatsapp' && (
                    <button
                      type="button"
                      onClick={() => setDeliveryChannel('whatsapp-cloud-api')}
                      className={`rounded-lg px-2.5 py-1 border cursor-pointer ${
                        deliveryChannel === 'whatsapp-cloud-api'
                          ? 'border-[#7B61FF]/50 bg-[#7B61FF]/20 text-[#C4B5FD]'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      WA Cloud API {config?.whatsappCloudConfigured ? '●' : '(setup)'}
                    </button>
                  )}
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage(e as unknown as React.FormEvent);
                      }
                    }}
                    placeholder={`Type ${activeThread.appLabel} message to ${activeThread.contactName}...`}
                    aria-label="Message text"
                    className="flex-1 min-w-0 resize-none rounded-xl bg-[#050B14] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
      )}
    </div>
  );
};

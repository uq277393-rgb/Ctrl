import React, { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';
import type { DeviceKind } from '../types';

interface EnrollDeviceViewProps {
  token: string;
  onExitEnroll: () => void;
}

interface InviteDetails {
  label: string;
  expiresAt: string;
  singleUse: boolean;
}

interface IncomingCommand {
  id: string;
  type: 'alert' | 'vibrate' | 'open-url' | 'clipboard-push';
  title: string;
  payload: string;
  createdAt: string;
}

interface ExtendedNav extends Navigator {
  deviceMemory?: number;
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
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

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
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
  const [consentChecked, setConsentChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Connected session state (held in memory only)
  const [deviceToken, setDeviceToken] = useState<string | null>(null);
  const [connectedName, setConnectedName] = useState('');
  const [lastHeartbeat, setLastHeartbeat] = useState<string>('');
  const [receivedCommands, setReceivedCommands] = useState<IncomingCommand[]>(
    []
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewCmdId, setPreviewCmdId] = useState<string | null>(null);
  const [disconnectedMsg, setDisconnectedMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/invites/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          invite?: InviteDetails;
        };
        if (!active) return;
        if (!res.ok || !data.ok || !data.invite) {
          setInviteError(
            data.error || 'This device invite link is invalid or expired.'
          );
        } else {
          setInviteInfo(data.invite);
        }
      })
      .catch(() => {
        if (active) setInviteError('Unable to verify invite link with server.');
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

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
    return {
      platform: navigator.platform || 'Web Client',
      cpuCores: navigator.hardwareConcurrency
        ? `${navigator.hardwareConcurrency} Threads`
        : 'Unknown',
      memoryInfo: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'Restricted',
      viewport: `${window.innerWidth}×${window.innerHeight}`,
      battery,
    };
  }, []);

  const handleApproveEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceName.trim()) {
      setSubmitError('Please enter a name for this device.');
      return;
    }
    if (!consentChecked) {
      setSubmitError(
        'Please check the consent box to confirm you want to register this device.'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const telemetry = await readLiveTelemetry();
      const res = await fetch('/api/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          consent: true,
          deviceName: deviceName.trim(),
          ownerName: ownerName.trim() || 'Authorized User',
          kind,
          ...telemetry,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        deviceToken?: string;
        deviceName?: string;
      };

      if (!res.ok || !data.ok || !data.deviceToken) {
        setSubmitError(data.error || 'Could not enroll this device.');
        setSubmitting(false);
        return;
      }

      setDeviceToken(data.deviceToken);
      setConnectedName(data.deviceName || deviceName.trim());
      setLastHeartbeat(new Date().toLocaleTimeString());
    } catch {
      setSubmitError('Network error while connecting to CTRL.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeIncomingCommand = useCallback(
    async (cmd: IncomingCommand, activeToken: string) => {
      if (cmd.type === 'vibrate' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([160, 70, 160]);
      }

      if (cmd.type === 'alert' && typeof Notification !== 'undefined') {
        if (Notification.permission === 'granted') {
          try {
            new Notification(cmd.title || 'CTRL Alert', { body: cmd.payload });
          } catch {
            // Ignore notification failures
          }
        }
      }

      if (cmd.type === 'clipboard-push') {
        try {
          await navigator.clipboard.writeText(cmd.payload);
        } catch {
          // User can click Copy button inside the UI
        }
      }

      try {
        await fetch(`/api/device/commands/${encodeURIComponent(cmd.id)}/ack`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Ignore ack error
      }
    },
    []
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
        return [...fresh, ...prev].slice(0, 20);
      });
    };

    const connectWs = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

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
            commands?: IncomingCommand[];
          };
          if (msg.type === 'device-ready') {
            setLastHeartbeat(new Date().toLocaleTimeString());
          } else if (msg.type === 'commands' && Array.isArray(msg.commands)) {
            setLastHeartbeat(new Date().toLocaleTimeString());
            applyIncomingCommands(msg.commands);
          } else if (msg.type === 'device-revoked') {
            setDeviceToken(null);
            setDisconnectedMsg(
              'This device session ended or was disconnected.'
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
        const res = await fetch('/api/device/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${deviceToken}`,
          },
          body: JSON.stringify({
            viewport: telemetry.viewport,
            battery: telemetry.battery,
          }),
        });

        if (res.status === 401) {
          if (!cancelled) {
            setDeviceToken(null);
            setDisconnectedMsg(
              'This device session ended or was disconnected.'
            );
          }
          return;
        }

        const data = (await res.json()) as {
          ok?: boolean;
          commands?: IncomingCommand[];
        };
        if (!cancelled && data.ok) {
          setLastHeartbeat(new Date().toLocaleTimeString());
          if (Array.isArray(data.commands) && data.commands.length > 0) {
            applyIncomingCommands(data.commands);
          }
        }
      } catch {
        // Retry next interval
      }
    };

    const interval = window.setInterval(tickTelemetry, 15000);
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

  const handleSelfDisconnect = async () => {
    if (!deviceToken) return;
    try {
      await fetch('/api/device/disconnect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${deviceToken}` },
      });
    } catch {
      // Ignore
    }
    setDeviceToken(null);
    setDisconnectedMsg('You have disconnected this device from CTRL.');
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
    <div className="min-h-screen bg-[#050B14] text-slate-100 flex items-center justify-center p-4">
      <div className="ctrl-glass w-full max-w-lg rounded-2xl p-6 sm:p-8 space-y-6">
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
              <p className="text-base font-semibold text-white">CTRL</p>
              <p className="text-xs text-slate-400">
                Authorized Device Enrollment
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
            Verifying invite link...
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
                  {disconnectedMsg ? 'Device Disconnected' : 'Invite Unavailable'}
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
          /* CONNECTED LIVE SESSION SCREEN */
          <div className="space-y-5">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-white">
                    {connectedName} is Connected to CTRL
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-200">
                    Online · Keep this tab open to receive authorized CTRL
                    alerts, URLs, and pings. Last sync: {lastHeartbeat}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                  <span>Incoming CTRL Commands</span>
                </h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {receivedCommands.length} received
                </span>
              </div>

              {receivedCommands.length === 0 ? (
                <div className="rounded-xl border border-white/8 bg-[#07101F] p-6 text-center text-xs text-slate-400">
                  Waiting for incoming commands from CTRL...
                </div>
              ) : (
                <ul className="space-y-2.5 max-h-72 overflow-y-auto">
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

                      <div className="flex items-center gap-2">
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
                              className="h-64 w-full bg-white"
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
              onClick={handleSelfDisconnect}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer"
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              <span>Disconnect This Device</span>
            </button>
          </div>
        ) : (
          /* CONSENT & ENROLLMENT FORM */
          <form onSubmit={handleApproveEnroll} className="space-y-4">
            <div className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] p-4 space-y-1.5">
              <p className="text-xs font-mono text-[#00E5FF]">
                Invite: {inviteInfo?.label}
              </p>
              <p className="text-sm text-slate-200 leading-relaxed">
                Approve below if you want to register this device in CTRL. Only
                basic device info (name, OS, screen size, battery, and live
                online status) is shared, and you can disconnect anytime.
              </p>
            </div>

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
                  placeholder="e.g. Zohaib's Phone"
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
                  placeholder="Enter your name..."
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

            <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#07101F]/70 p-3 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => {
                  setConsentChecked(e.target.checked);
                  if (submitError) setSubmitError('');
                }}
                className="mt-0.5 h-4 w-4 accent-[#00E5FF]"
              />
              <span>
                I willingly consent to register this device in CTRL for
                authorized status monitoring and remote commands.
              </span>
            </label>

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
                disabled={submitting}
                className="flex-1 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Connecting...' : 'Approve & Connect'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

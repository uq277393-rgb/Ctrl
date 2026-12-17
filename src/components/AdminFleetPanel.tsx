import React, { useState, useEffect, useCallback } from 'react';
import {
  Link2,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  Smartphone,
  Monitor,
  Laptop,
  Server,
  Send,
  Bell,
  Vibrate,
  ExternalLink,
  Clipboard,
  ShieldCheck,
  Share2,
} from 'lucide-react';
import type { DeviceKind } from '../types';
import { apiFetch, getApiBaseUrl, readApiJson } from '../utils/api';

interface AdminFleetPanelProps {
  adminEmail: string;
  getAdminToken: () => Promise<string | null>;
  onAuditEvent?: (action: string, detail: string) => void;
}

interface InviteSummary {
  id: string;
  label: string;
  singleUse: boolean;
  usedCount: number;
  revoked: boolean;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

interface RemoteCommandRecord {
  id: string;
  type: 'alert' | 'vibrate' | 'open-url' | 'clipboard-push';
  title: string;
  payload: string;
  status: 'queued' | 'delivered' | 'executed';
  createdAt: string;
}

interface EnrolledDeviceRecord {
  id: string;
  deviceName: string;
  ownerName: string;
  kind: DeviceKind;
  platform: string;
  cpuCores: string;
  memoryInfo: string;
  viewport: string;
  battery: string;
  enrolledAt: string;
  lastSeen: string;
  isOnline: boolean;
  commands: RemoteCommandRecord[];
}

export const AdminFleetPanel: React.FC<AdminFleetPanelProps> = ({
  adminEmail,
  getAdminToken,
  onAuditEvent,
}) => {
  // Invite creation state
  const [inviteLabel, setInviteLabel] = useState('');
  const [expiresMinutes, setExpiresMinutes] = useState(60);
  const [singleUse, setSingleUse] = useState(false);
  const [latestLink, setLatestLink] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [invites, setInvites] = useState<InviteSummary[]>([]);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [panelError, setPanelError] = useState('');

  // Enrolled devices state
  const [enrolledDevices, setEnrolledDevices] = useState<
    EnrolledDeviceRecord[]
  >([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [cmdInputs, setCmdInputs] = useState<Record<string, string>>({});
  const [cmdTypes, setCmdTypes] = useState<
    Record<string, 'alert' | 'open-url' | 'clipboard-push'>
  >({});
  const [cmdFeedback, setCmdFeedback] = useState<Record<string, string>>({});

  const fetchFleetData = useCallback(async () => {
    const token = await getAdminToken();
    if (!token) return;
    setLoadingDevices(true);
    try {
      const [devRes, invRes] = await Promise.all([
        apiFetch('/api/admin/devices', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        apiFetch('/api/admin/invites', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const devData = await readApiJson<{
        ok?: boolean;
        error?: string;
        devices?: EnrolledDeviceRecord[];
      }>(devRes);
      const invData = await readApiJson<{
        ok?: boolean;
        error?: string;
        invites?: InviteSummary[];
      }>(invRes);

      if (!devRes.ok || !invRes.ok) {
        setPanelError(
          devData.error ||
            invData.error ||
            'Unable to verify Admin session with server.'
        );
        return;
      }

      setPanelError('');
      if (devData.ok && Array.isArray(devData.devices)) {
        setEnrolledDevices(devData.devices);
      }
      if (invData.ok && Array.isArray(invData.invites)) {
        setInvites(invData.invites);
      }
    } catch {
      // Ignore temporary network hiccup
    } finally {
      setLoadingDevices(false);
    }
  }, [getAdminToken]);

  useEffect(() => {
    void fetchFleetData();
    const timer = window.setInterval(fetchFleetData, 5000);
    return () => window.clearInterval(timer);
  }, [fetchFleetData]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getAdminToken();
    if (!token) return;
    setCreatingInvite(true);
    try {
      const res = await apiFetch('/api/admin/invites', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          label: inviteLabel.trim() || 'Authorized Device Invite',
          expiresInMinutes: expiresMinutes,
          singleUse,
        }),
      });
      const data = await readApiJson<{
        ok?: boolean;
        enrollPath?: string;
        error?: string;
      }>(res);
      if (res.ok && data.ok && data.enrollPath) {
        const baseOrigin = getApiBaseUrl() || window.location.origin;
        const fullUrl = `${baseOrigin}${data.enrollPath}`;
        setLatestLink(fullUrl);
        setInviteLabel('');
        setPanelError('');
        onAuditEvent?.('Generated device invite link', fullUrl);
        void fetchFleetData();
      } else {
        setPanelError(data.error || 'Could not generate invite link.');
      }
    } catch {
      setPanelError('Unable to reach CTRL server.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyLatestLink = async () => {
    if (!latestLink) return;
    try {
      await navigator.clipboard.writeText(latestLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleShareInvite = async () => {
    if (!latestLink) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'CTRL Device Control Invite',
          text: 'Click this link to connect your device to CTRL with your consent:',
          url: latestLink,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    void handleCopyLatestLink();
  };

  const handleRevokeInvite = async (id: string) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(`/api/admin/invites/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    void fetchFleetData();
  };

  const handleSendCommand = async (
    deviceId: string,
    type: 'alert' | 'vibrate' | 'open-url' | 'clipboard-push',
    payload: string
  ) => {
    const token = await getAdminToken();
    if (!token) return;
    try {
      const res = await apiFetch(
        `/api/admin/devices/${encodeURIComponent(deviceId)}/command`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type,
            title: 'CTRL Admin Command',
            payload,
          }),
        }
      );
      const data = await readApiJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !data.ok) {
        setCmdFeedback((p) => ({
          ...p,
          [deviceId]: data.error || 'Command failed.',
        }));
      } else {
        setCmdFeedback((p) => ({
          ...p,
          [deviceId]: `Sent ${type} command to device.`,
        }));
        setCmdInputs((p) => ({ ...p, [deviceId]: '' }));
        onAuditEvent?.(`Sent ${type} command`, `Device ID ${deviceId}`);
        void fetchFleetData();
      }
    } catch {
      setCmdFeedback((p) => ({
        ...p,
        [deviceId]: 'Unable to reach CTRL server.',
      }));
    }
  };

  const handleRemoveDevice = async (deviceId: string, name: string) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(`/api/admin/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    onAuditEvent?.(`Disconnected enrolled device: ${name}`, deviceId);
    void fetchFleetData();
  };

  return (
    <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-6 border border-[#7B61FF]/30">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7B61FF]/15 border border-[#7B61FF]/35 text-[#7B61FF]">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-white">
                Admin Invite Links &amp; Remote Device Enrollment
              </h2>
              <span className="text-xs font-mono text-emerald-400">
                · {adminEmail}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Only visible to your verified Admin account. Send an invite link to
              register consented mobile phones and PCs.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void fetchFleetData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loadingDevices ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Sync Fleet</span>
        </button>
      </div>

      {panelError && (
        <p className="text-xs text-rose-400" role="alert">
          {panelError}
        </p>
      )}

      <div className="space-y-6">
        {/* Invite Link Generator */}
        <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 sm:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            1. Generate Shareable Invite Link
          </h3>

          <form
            onSubmit={handleCreateInvite}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label
                htmlFor="inv-label"
                className="block text-xs text-slate-400 mb-1"
              >
                Invite Label
              </label>
              <input
                id="inv-label"
                type="text"
                value={inviteLabel}
                onChange={(e) => setInviteLabel(e.target.value)}
                placeholder="e.g. Friend's Android Phone, Office PC..."
                className="w-full rounded-xl bg-[#050B14] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="inv-exp"
                className="block text-xs text-slate-400 mb-1"
              >
                Expires In
              </label>
              <select
                id="inv-exp"
                value={expiresMinutes}
                onChange={(e) => setExpiresMinutes(Number(e.target.value))}
                className="w-full rounded-xl bg-[#050B14] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
              >
                <option value={15}>15 Minutes</option>
                <option value={60}>1 Hour</option>
                <option value={1440}>24 Hours</option>
                <option value={10080}>7 Days</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex items-center h-10">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={singleUse}
                  onChange={(e) => setSingleUse(e.target.checked)}
                  className="h-4 w-4 accent-[#00E5FF]"
                />
                <span>Single-use</span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingInvite}
                className="w-full rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {creatingInvite ? 'Creating...' : 'Create Link'}
              </button>
            </div>
          </form>

          {latestLink && (
            <div className="rounded-xl border border-[#00E5FF]/35 bg-[#050B14] p-3.5 space-y-2.5">
              <p className="text-xs font-medium text-[#00E5FF]">
                Send this link to the user — when they open it and approve,
                their device appears below:
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={latestLink}
                  aria-label="Generated invite link"
                  className="flex-1 min-w-0 rounded-lg bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-xs text-slate-200 outline-none"
                />
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyLatestLink}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareInvite}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#7B61FF]/40 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {invites.length > 0 && (
            <div className="pt-2 border-t border-white/8">
              <p className="text-xs text-slate-400 mb-2">
                Active &amp; Recent Invites
              </p>
              <ul className="divide-y divide-white/6">
                {invites.slice(0, 5).map((inv) => (
                  <li
                    key={inv.id}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-slate-200 font-medium">
                        {inv.label}
                      </span>
                      <span className="text-slate-500 mx-2">·</span>
                      <span className="text-slate-400 tabular-nums">
                        Used {inv.usedCount}×
                      </span>
                      <span className="text-slate-500 mx-2">·</span>
                      <span
                        className={
                          inv.expired || inv.revoked
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }
                      >
                        {inv.expired ? 'Expired' : 'Active'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeInvite(inv.id)}
                      aria-label={`Revoke invite ${inv.label}`}
                      className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Enrolled Remote Devices */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-emerald-400"
                aria-hidden="true"
              />
              <span>
                2. Enrolled Remote Devices ({enrolledDevices.length})
              </span>
            </h3>
            <span className="text-xs text-slate-400">
              Auto-syncing every 5s
            </span>
          </div>

          {enrolledDevices.length === 0 ? (
            <div className="rounded-xl border border-white/8 bg-[#07101F] p-8 text-center text-xs text-slate-400">
              No remote users have enrolled via invite link yet. Generate and
              share an invite link above to connect a mobile phone or PC.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {enrolledDevices.map((dev) => {
                const Icon =
                  dev.kind === 'Mobile'
                    ? Smartphone
                    : dev.kind === 'Laptop'
                      ? Laptop
                      : dev.kind === 'Server'
                        ? Server
                        : Monitor;
                const activeType = cmdTypes[dev.id] || 'alert';

                return (
                  <article
                    key={dev.id}
                    className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#00E5FF]/15 text-[#00E5FF]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-white truncate">
                            {dev.deviceName}
                          </h4>
                          <p className="text-xs text-slate-400 truncate">
                            {dev.ownerName} · {dev.kind} · {dev.platform}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-xs font-mono ${
                            dev.isOnline ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {dev.isOnline ? 'Online' : 'Offline'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveDevice(dev.id, dev.deviceName)
                          }
                          aria-label={`Disconnect ${dev.deviceName}`}
                          className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs text-slate-300 border-y border-white/8 py-2">
                      <div>
                        <span className="text-slate-500 block">CPU</span>
                        <span className="tabular-nums">{dev.cpuCores}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Battery</span>
                        <span className="tabular-nums">{dev.battery}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Screen</span>
                        <span className="tabular-nums">{dev.viewport}</span>
                      </div>
                    </div>

                    {/* Quick Remote Actions */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleSendCommand(
                            dev.id,
                            'alert',
                            `Admin ping from CTRL (${new Date().toLocaleTimeString()})`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#050B14] px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                      >
                        <Bell
                          className="h-3.5 w-3.5 text-[#00E5FF]"
                          aria-hidden="true"
                        />
                        <span>Ping Alert</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleSendCommand(dev.id, 'vibrate', 'Haptic Ping')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#050B14] px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                      >
                        <Vibrate
                          className="h-3.5 w-3.5 text-[#7B61FF]"
                          aria-hidden="true"
                        />
                        <span>Vibrate Mobile</span>
                      </button>
                    </div>

                    {/* Custom Remote Command Bar */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={activeType}
                        onChange={(e) =>
                          setCmdTypes((p) => ({
                            ...p,
                            [dev.id]: e.target.value as
                              | 'alert'
                              | 'open-url'
                              | 'clipboard-push',
                          }))
                        }
                        aria-label={`Command type for ${dev.deviceName}`}
                        className="rounded-lg bg-[#050B14] border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-[#00E5FF]"
                      >
                        <option value="alert">Alert Message</option>
                        <option value="open-url">Send URL</option>
                        <option value="clipboard-push">Push Text</option>
                      </select>

                      <div className="flex flex-1 gap-1.5">
                        <input
                          type="text"
                          value={cmdInputs[dev.id] || ''}
                          onChange={(e) =>
                            setCmdInputs((p) => ({
                              ...p,
                              [dev.id]: e.target.value,
                            }))
                          }
                          placeholder={
                            activeType === 'open-url'
                              ? 'https://...'
                              : 'Enter message or text...'
                          }
                          aria-label={`Command payload for ${dev.deviceName}`}
                          className="flex-1 min-w-0 rounded-lg bg-[#050B14] border border-white/10 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleSendCommand(
                              dev.id,
                              activeType,
                              cmdInputs[dev.id] || ''
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer shrink-0"
                        >
                          {activeType === 'open-url' ? (
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          ) : activeType === 'clipboard-push' ? (
                            <Clipboard
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          ) : (
                            <Send className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>Send</span>
                        </button>
                      </div>
                    </div>

                    {cmdFeedback[dev.id] && (
                      <p className="text-xs font-mono text-[#00E5FF]">
                        {cmdFeedback[dev.id]}
                      </p>
                    )}

                    {dev.commands.length > 0 && (
                      <div className="text-xs text-slate-400 pt-1">
                        Latest:{' '}
                        <span className="text-slate-200">
                          {dev.commands[0].type}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono text-[#00E5FF]">
                          {dev.commands[0].status}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

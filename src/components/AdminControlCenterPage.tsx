import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Sliders,
  Crown,
  Users,
  Smartphone,
  RefreshCw,
  CheckCircle2,
  XCircle,
  KeyRound,
  Copy,
  Check,
  Trash2,
  Lock,
  Unlock,
  Megaphone,
  ShieldAlert,
} from 'lucide-react';
import type {
  DeviceSecurityEvent,
  InAppViewerTarget,
  MembershipCodeSummary,
  MembershipPlanId,
  MembershipRequestRecord,
  PairedDeviceRecord,
  SiteGovernanceConfig,
} from '../types';
import { adminUpdateUserMembershipInFirestore } from '../firebase';
import {
  AdminAccountsPage,
  type AccountGovernanceEntry,
} from './AdminAccountsPage';
import { AdminFleetPanel } from './AdminFleetPanel';
import { apiFetch, readApiJson } from '../utils/api';

interface AdminControlCenterPageProps {
  adminEmail: string;
  getAdminToken: () => Promise<string | null>;
  onOpenInApp?: (target: InAppViewerTarget) => void;
  onSiteConfigUpdated?: () => Promise<void>;
  onAuditEvent?: (action: string, detail: string) => void;
}

type AdminTab = 'overview' | 'memberships' | 'accounts' | 'devices';

interface AccountSummaryRow {
  accountKey: string;
  uid?: string;
  displayName: string;
  email?: string;
  authMode: 'google' | 'operator';
}

interface OverviewResponse {
  ok?: boolean;
  error?: string;
  siteConfig?: SiteGovernanceConfig;
  memberships?: Record<string, AccountGovernanceEntry>;
  requests?: MembershipRequestRecord[];
  codes?: MembershipCodeSummary[];
  securityEvents?: DeviceSecurityEvent[];
  allDevices?: PairedDeviceRecord[];
  accountSummaries?: AccountSummaryRow[];
  stats?: {
    totalAccounts: number;
    proMembers: number;
    suspendedAccounts: number;
    pendingRequests: number;
    totalDevices: number;
    onlineDevices: number;
  };
}

export const AdminControlCenterPage: React.FC<AdminControlCenterPageProps> = ({
  adminEmail,
  getAdminToken,
  onOpenInApp,
  onSiteConfigUpdated,
  onAuditEvent,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [siteConfig, setSiteConfig] = useState<SiteGovernanceConfig>({
    maintenanceMode: false,
    maintenanceMessage:
      'CTRL is undergoing scheduled Admin maintenance. Only Verified Admin has full control.',
    localMobileOnlyMode: true,
    allowOperatorLogins: true,
    broadcastMessage: '',
    latestAppVersion: '2.4.0',
    apkDownloadUrl: '',
    updateReleaseNotes: '',
    updateAnnouncedAt: '',
    updatedAt: '',
  });
  const [memberships, setMemberships] = useState<
    Record<string, AccountGovernanceEntry>
  >({});
  const [requests, setRequests] = useState<MembershipRequestRecord[]>([]);
  const [codes, setCodes] = useState<MembershipCodeSummary[]>([]);
  const [securityEvents, setSecurityEvents] = useState<DeviceSecurityEvent[]>(
    []
  );
  const [allDevices, setAllDevices] = useState<PairedDeviceRecord[]>([]);
  const [accountSummaries, setAccountSummaries] = useState<AccountSummaryRow[]>(
    []
  );
  const [stats, setStats] = useState({
    totalAccounts: 0,
    proMembers: 0,
    suspendedAccounts: 0,
    pendingRequests: 0,
    totalDevices: 0,
    onlineDevices: 0,
  });

  // Direct Admin Switcher Form
  const [directTarget, setDirectTarget] = useState('');
  const [directPlanId, setDirectPlanId] =
    useState<MembershipPlanId>('personal_monthly');
  const [directOrgName, setDirectOrgName] = useState('');
  const [directUnlimited, setDirectUnlimited] = useState(false);

  // Activation Code Generator Form
  const [codeLabel, setCodeLabel] = useState('CTRL Pro Pass');
  const [codePlanId, setCodePlanId] =
    useState<MembershipPlanId>('personal_monthly');
  const [codeMaxUses, setCodeMaxUses] = useState(1);
  const [codeHours, setCodeHours] = useState(168);
  const [mintedCode, setMintedCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadOverview = useCallback(async () => {
    const token = await getAdminToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await readApiJson<OverviewResponse>(res);
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not load Admin overview.');
        return;
      }
      setError('');
      if (data.siteConfig) setSiteConfig(data.siteConfig);
      if (data.memberships) setMemberships(data.memberships);
      if (data.requests) setRequests(data.requests);
      if (data.codes) setCodes(data.codes);
      if (data.securityEvents) setSecurityEvents(data.securityEvents);
      if (data.allDevices) setAllDevices(data.allDevices);
      if (data.accountSummaries) setAccountSummaries(data.accountSummaries);
      if (data.stats) setStats(data.stats);
    } catch {
      setError('Failed to connect to Admin backend.');
    } finally {
      setLoading(false);
    }
  }, [getAdminToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveSiteConfig = async (
    partial: Partial<SiteGovernanceConfig>
  ) => {
    const token = await getAdminToken();
    if (!token) return;
    setSavingConfig(true);
    try {
      const next = { ...siteConfig, ...partial };
      setSiteConfig(next);
      const res = await apiFetch('/api/admin/site-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(next),
      });
      const data = await readApiJson<{ ok?: boolean; error?: string }>(res);
      if (res.ok && data.ok) {
        setNotice('Website governance settings saved and broadcast.');
        window.setTimeout(() => setNotice(''), 2500);
        onAuditEvent?.('Updated website governance settings', JSON.stringify(partial));
        await onSiteConfigUpdated?.();
        void loadOverview();
      } else {
        setError(data.error || 'Could not save website governance settings.');
      }
    } catch {
      setError('Unable to reach CTRL server while saving website settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResolveRequest = async (
    reqItem: MembershipRequestRecord,
    decision: 'approved' | 'rejected'
  ) => {
    const token = await getAdminToken();
    if (!token) return;
    const res = await apiFetch(
      `/api/admin/membership-requests/${encodeURIComponent(reqItem.id)}/resolve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ decision }),
      }
    );
    const data = await readApiJson<{ ok?: boolean; error?: string }>(res);
    if (res.ok && data.ok) {
      if (decision === 'approved' && reqItem.ownerAccountKey.startsWith('fb_')) {
        const uid = reqItem.ownerAccountKey.slice(3);
        void adminUpdateUserMembershipInFirestore(uid, 'member', 'active').catch(
          () => {}
        );
      }
      onAuditEvent?.(
        `Membership request ${decision}`,
        `${reqItem.displayName} (${reqItem.ownerAccountKey})`
      );
      await loadOverview();
    } else if (data.error) {
      setError(data.error);
    }
  };

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getAdminToken();
    if (!token) return;
    const res = await apiFetch('/api/admin/membership-codes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        label: codeLabel.trim() || 'CTRL Pro Pass',
        planId: codePlanId,
        maxUses: codeMaxUses,
        expiresInHours: codeHours,
      }),
    });
    const data = await readApiJson<{ ok?: boolean; code?: string; error?: string }>(res);
    if (res.ok && data.ok && data.code) {
      setMintedCode(data.code);
      onAuditEvent?.('Generated Pro activation code', `${codeLabel} (${codePlanId})`);
      await loadOverview();
    } else if (data.error) {
      setError(data.error);
    }
  };

  const handleRevokeCode = async (id: string) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(`/api/admin/membership-codes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await loadOverview();
  };

  const handleChangeAccountMembership = async (
    accountKey: string,
    uid: string | undefined,
    tier: 'local' | 'member',
    status: 'active' | 'suspended',
    planId?: MembershipPlanId,
    organizationName?: string,
    unlimited?: boolean
  ) => {
    const token = await getAdminToken();
    if (!token) return;
    const res = await apiFetch(
      `/api/admin/accounts/${encodeURIComponent(accountKey)}/membership`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tier,
          status,
          planId,
          organizationName,
          unlimited,
        }),
      }
    );
    const data = await readApiJson<{
      ok?: boolean;
      error?: string;
      membership?: { accountKey: string; tier: 'local' | 'member'; status: 'active' | 'suspended'; planId?: string };
    }>(res);
    if (!res.ok || !data.ok) {
      setError(data.error || 'Could not update user membership.');
      return;
    }
    setError('');
    setNotice(
      tier === 'member'
        ? `Membership turned ON (${data.membership?.planId || planId || 'Pro'}) for ${accountKey}.`
        : `Membership set to Local Free (OFF) for ${accountKey}.`
    );
    window.setTimeout(() => setNotice(''), 2800);
    const resolvedKey = data.membership?.accountKey || accountKey;
    const targetUid =
      uid || (resolvedKey.startsWith('fb_') ? resolvedKey.slice(3) : undefined);
    if (targetUid) {
      void adminUpdateUserMembershipInFirestore(targetUid, tier, status).catch(
        () => {}
      );
    }
    onAuditEvent?.(
      'Updated account membership governance',
      `${resolvedKey}: tier=${tier}, plan=${planId || 'default'}, status=${status}`
    );
    await loadOverview();
  };

  const handleDirectMembershipApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = directTarget.trim();
    if (!target) return;
    const nextTier = directPlanId === 'free_local' ? 'local' : 'member';
    const matched = accountSummaries.find(
      (a) =>
        a.accountKey === target ||
        (a.email && a.email.toLowerCase() === target.toLowerCase())
    );
    await handleChangeAccountMembership(
      target,
      matched?.uid,
      nextTier,
      'active',
      directPlanId,
      directOrgName.trim() || undefined,
      directUnlimited
    );
  };

  const handleToggleDeviceLock = async (dev: PairedDeviceRecord) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(`/api/admin/devices/${encodeURIComponent(dev.id)}/lock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ locked: !dev.locked }),
    });
    await loadOverview();
  };

  const handleKillDevice = async (id: string) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(`/api/admin/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await loadOverview();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>FULL WEBSITE ADMIN CONTROL · {adminEmail}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            CTRL Admin Control Panel
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Master governance over website access modes, Pro Memberships,
            accounts, paired mobile robots, and anti-hijack security logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/15 px-4 py-2 text-xs sm:text-sm font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync All Controls</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
        {(
          [
            ['overview', 'Website Control', Sliders],
            [
              'memberships',
              `Memberships & Codes (${stats.pendingRequests})`,
              Crown,
            ],
            ['accounts', `Accounts (${stats.totalAccounts})`, Users],
            [
              'devices',
              `Devices & Security (${stats.totalDevices})`,
              Smartphone,
            ],
          ] as [AdminTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === id
                ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {error && (
        <p
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200"
          role="status"
        >
          {notice}
        </p>
      )}

      {/* TAB 1: WEBSITE GOVERNANCE & OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              ['Accounts', stats.totalAccounts, 'text-white'],
              ['Pro Members', stats.proMembers, 'text-emerald-400'],
              ['Pending Requests', stats.pendingRequests, 'text-amber-300'],
              ['Suspended', stats.suspendedAccounts, 'text-rose-400'],
              ['Online Robots', stats.onlineDevices, 'text-[#00E5FF]'],
              ['Paired Devices', stats.totalDevices, 'text-[#7B61FF]'],
            ].map(([label, val, color]) => (
              <div key={String(label)} className="ctrl-glass rounded-2xl p-4">
                <p className="text-xs text-slate-400">{label}</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>
                  {val}
                </p>
              </div>
            ))}
          </div>

          <section className="ctrl-glass rounded-2xl p-6 space-y-5 border border-[#00E5FF]/20">
            <h2 className="text-lg font-semibold text-white">
              Global Website Access &amp; Governance Controls
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Local Free = Mobile Only
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Restricts Local users to Command Center &amp; their own
                    Mobile Robot. Pro Membership is required for full features.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void handleSaveSiteConfig({
                      localMobileOnlyMode: !siteConfig.localMobileOnlyMode,
                    })
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                    siteConfig.localMobileOnlyMode
                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 border border-white/10 text-slate-300'
                  }`}
                >
                  {siteConfig.localMobileOnlyMode
                    ? 'Enforced ON'
                    : 'Open Mode (OFF)'}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Guest Operator Sessions
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Control whether users can start new local sessions without
                    signing in with Google.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void handleSaveSiteConfig({
                      allowOperatorLogins: !siteConfig.allowOperatorLogins,
                    })
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                    siteConfig.allowOperatorLogins
                      ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/40 text-[#00E5FF]'
                      : 'bg-amber-500/20 border border-amber-500/40 text-amber-200'
                  }`}
                >
                  {siteConfig.allowOperatorLogins
                    ? 'Allowed (ON)'
                    : 'Paused (Google Required)'}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Maintenance Lockdown
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Immediately locks non-Admin workspaces during upgrades or
                    maintenance.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void handleSaveSiteConfig({
                      maintenanceMode: !siteConfig.maintenanceMode,
                    })
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                    siteConfig.maintenanceMode
                      ? 'bg-rose-500/25 border border-rose-500/50 text-rose-200'
                      : 'bg-white/5 border border-white/10 text-slate-300'
                  }`}
                >
                  {siteConfig.maintenanceMode
                    ? 'Maintenance ACTIVE'
                    : 'Normal Live Mode'}
                </button>
              </div>
            </div>

            {siteConfig.maintenanceMode && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={siteConfig.maintenanceMessage}
                  onChange={(e) =>
                    setSiteConfig((p) => ({
                      ...p,
                      maintenanceMessage: e.target.value,
                    }))
                  }
                  aria-label="Maintenance message"
                  className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleSaveSiteConfig({
                      maintenanceMessage: siteConfig.maintenanceMessage,
                    })
                  }
                  className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
                >
                  Save Maintenance Notice
                </button>
              </div>
            )}

            {/* Live Global Broadcast */}
            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <label
                htmlFor="admin-broadcast-input"
                className="flex items-center gap-2 text-sm font-semibold text-white"
              >
                <Megaphone className="h-4 w-4 text-[#7B61FF]" />
                <span>Live Website Broadcast Banner</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="admin-broadcast-input"
                  type="text"
                  value={siteConfig.broadcastMessage}
                  onChange={(e) =>
                    setSiteConfig((p) => ({
                      ...p,
                      broadcastMessage: e.target.value,
                    }))
                  }
                  placeholder="Announce updates or notices to all active CTRL users..."
                  className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#7B61FF]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleSaveSiteConfig({
                      broadcastMessage: siteConfig.broadcastMessage,
                    })
                  }
                  className="rounded-xl bg-[#7B61FF] px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Publish Notice
                </button>
                {siteConfig.broadcastMessage && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveSiteConfig({ broadcastMessage: '' })
                    }
                    className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* App & APK Update Release Push */}
            <div className="border-t border-white/10 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <RefreshCw className="h-4 w-4 text-[#00E5FF]" />
                  <span>App &amp; APK Update Notification Push</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  Website updates sync automatically to PWA; push here to notify
                  app &amp; APK users immediately.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={siteConfig.latestAppVersion || ''}
                  onChange={(e) =>
                    setSiteConfig((p) => ({
                      ...p,
                      latestAppVersion: e.target.value,
                    }))
                  }
                  aria-label="Latest App or APK version"
                  placeholder="Version (e.g. 2.5.0)"
                  className="rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <input
                  type="url"
                  value={siteConfig.apkDownloadUrl || ''}
                  onChange={(e) =>
                    setSiteConfig((p) => ({
                      ...p,
                      apkDownloadUrl: e.target.value,
                    }))
                  }
                  aria-label="Optional APK download URL"
                  placeholder="Optional APK download link (https://...)"
                  className="rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={siteConfig.updateReleaseNotes || ''}
                  onChange={(e) =>
                    setSiteConfig((p) => ({
                      ...p,
                      updateReleaseNotes: e.target.value,
                    }))
                  }
                  aria-label="Update release notes"
                  placeholder="What changed in this update? (shown in user popup)"
                  className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void handleSaveSiteConfig({
                      latestAppVersion: siteConfig.latestAppVersion || '2.4.0',
                      apkDownloadUrl: siteConfig.apkDownloadUrl || '',
                      updateReleaseNotes: siteConfig.updateReleaseNotes || '',
                      updateAnnouncedAt: new Date().toISOString(),
                    })
                  }
                  className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-xs font-semibold text-[#050B14] cursor-pointer whitespace-nowrap"
                >
                  Notify App Users
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: MEMBERSHIPS & ACTIVATION CODES */}
      {tab === 'memberships' && (
        <div className="space-y-6">
          {/* Direct Admin Switcher: Turn Membership ON/OFF Anytime */}
          <section className="ctrl-glass rounded-2xl p-6 space-y-4 border border-[#00E5FF]/25">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Instant User Membership Switch (Turn ON / OFF Anytime)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pick any registered user (or type their Google email) to turn
                Personal Pro or Company Enterprise ON or OFF immediately.
              </p>
            </div>

            <form
              onSubmit={handleDirectMembershipApply}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-4">
                <label className="block text-xs text-slate-400 mb-1">
                  User Email or Account ID
                </label>
                <input
                  type="text"
                  list="ctrl-admin-accounts-list"
                  value={directTarget}
                  onChange={(e) => setDirectTarget(e.target.value)}
                  placeholder="user@gmail.com or select user..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <datalist id="ctrl-admin-accounts-list">
                  {accountSummaries
                    .filter(
                      (a) =>
                        a.email?.toLowerCase() !== adminEmail.toLowerCase()
                    )
                    .map((a) => (
                      <option
                        key={a.accountKey}
                        value={a.email || a.accountKey}
                      >
                        {a.displayName} ({a.authMode})
                      </option>
                    ))}
                </datalist>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs text-slate-400 mb-1">
                  Plan Tier
                </label>
                <select
                  value={directPlanId}
                  onChange={(e) =>
                    setDirectPlanId(e.target.value as MembershipPlanId)
                  }
                  aria-label="Select plan tier for direct activation"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  <option value="personal_monthly">
                    ON · Personal Pro (PKR 1,299/mo)
                  </option>
                  <option value="personal_yearly">
                    ON · Personal Pro (PKR 25,000/yr)
                  </option>
                  <option value="company_monthly">
                    ON · Company Enterprise (PKR 5,000/mo)
                  </option>
                  <option value="company_yearly">
                    ON · Company Enterprise (PKR 50,000/yr)
                  </option>
                  <option value="free_local">
                    OFF · Local Free (Mobile Only)
                  </option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs text-slate-400 mb-1">
                  Company Name (Optional)
                </label>
                <input
                  type="text"
                  value={directOrgName}
                  onChange={(e) => setDirectOrgName(e.target.value)}
                  placeholder="Optional org / team"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={!directTarget.trim()}
                  className="w-full rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer"
                >
                  Apply Now
                </button>
              </div>
            </form>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={directUnlimited}
                onChange={(e) => setDirectUnlimited(e.target.checked)}
                className="rounded border-white/20 bg-[#07101F]"
              />
              <span>Keep membership ON indefinitely (no automatic expiry date)</span>
            </label>
          </section>

          {/* Pending Requests */}
          <section className="ctrl-glass rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-white">
              Paid Orders &amp; Membership Requests ({requests.length})
            </h2>

            {requests.length === 0 ? (
              <p className="text-xs text-slate-400">
                No Pro Membership requests submitted yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {requests.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-white">
                          {r.displayName}
                        </span>
                        {r.email && (
                          <span className="font-mono text-[#00E5FF]">
                            {r.email}
                          </span>
                        )}
                        <span className="font-mono text-emerald-300">
                          {r.planLabel || 'Personal Pro'}
                          {typeof r.pricePkr === 'number' && r.pricePkr > 0
                            ? ` · PKR ${r.pricePkr.toLocaleString()}`
                            : ''}
                        </span>
                        {r.organizationName && (
                          <span className="font-mono text-[#7B61FF]">
                            [{r.organizationName}]
                          </span>
                        )}
                      </div>
                      {r.paymentReference && (
                        <p className="text-xs font-mono text-amber-300">
                          Payment / Txn Ref: {r.paymentReference}
                        </p>
                      )}
                      <p className="text-xs text-slate-300">{r.reason}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        ID: {r.ownerAccountKey} · Requested{' '}
                        {new Date(r.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {r.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleResolveRequest(r, 'approved')
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Turn ON (Approve)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleResolveRequest(r, 'rejected')
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      ) : (
                        <span
                          className={`text-xs font-mono uppercase ${
                            r.status === 'approved'
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {r.status}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Activation Code Minting */}
          <section className="ctrl-glass rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#00E5FF]" />
              <h2 className="text-lg font-semibold text-white">
                Generate Plan Activation Codes (Zero Paid APIs)
              </h2>
            </div>

            <form
              onSubmit={handleCreateCode}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-xs text-slate-400 mb-1">
                  Pass Label
                </label>
                <input
                  type="text"
                  value={codeLabel}
                  onChange={(e) => setCodeLabel(e.target.value)}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs text-slate-400 mb-1">
                  Unlocks Plan
                </label>
                <select
                  value={codePlanId}
                  onChange={(e) =>
                    setCodePlanId(e.target.value as MembershipPlanId)
                  }
                  aria-label="Select plan unlocked by activation code"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  <option value="personal_monthly">
                    Personal Monthly (PKR 1,299)
                  </option>
                  <option value="personal_yearly">
                    Personal Yearly (PKR 25,000)
                  </option>
                  <option value="company_monthly">
                    Company Monthly (PKR 5,000)
                  </option>
                  <option value="company_yearly">
                    Company Yearly (PKR 50,000)
                  </option>
                </select>
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-slate-400 mb-1">
                  Uses
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={codeMaxUses}
                  onChange={(e) => setCodeMaxUses(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">
                  Expiry (Hrs)
                </label>
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={codeHours}
                  onChange={(e) => setCodeHours(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
                >
                  Mint Code
                </button>
              </div>
            </form>

            {mintedCode && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono text-emerald-300">
                    NEW ACTIVATION CODE (COPY TO SHARE)
                  </p>
                  <p className="text-base font-mono font-bold text-white tracking-wider">
                    {mintedCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(mintedCode);
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1500);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 cursor-pointer"
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            )}

            {codes.length > 0 && (
              <ul className="divide-y divide-white/8 border-t border-white/8 pt-2">
                {codes.map((c) => (
                  <li
                    key={c.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-medium text-white">{c.label}</span>
                      <span className="text-slate-500 mx-2">·</span>
                      <span className="font-mono text-[#00E5FF]">
                        {c.planId || 'personal_monthly'}
                      </span>
                      <span className="text-slate-500 mx-2">·</span>
                      <span className="text-slate-300 tabular-nums">
                        Used {c.usedCount}/{c.maxUses}
                      </span>
                      <span className="text-slate-500 mx-2">·</span>
                      <span
                        className={
                          c.expired ? 'text-amber-300' : 'text-emerald-400'
                        }
                      >
                        {c.expired ? 'Expired' : 'Active'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevokeCode(c.id)}
                      className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                      aria-label={`Revoke code ${c.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: FULL ACCOUNTS DIRECTORY & GOVERNANCE */}
      {tab === 'accounts' && (
        <AdminAccountsPage
          adminEmail={adminEmail}
          getAdminToken={getAdminToken}
          onOpenInApp={onOpenInApp}
          memberships={memberships}
          onChangeMembership={handleChangeAccountMembership}
        />
      )}

      {/* TAB 4: GLOBAL DEVICES, INVITE FLEET & SECURITY LOGS */}
      {tab === 'devices' && (
        <div className="space-y-6">
          <AdminFleetPanel
            adminEmail={adminEmail}
            getAdminToken={getAdminToken}
            onAuditEvent={onAuditEvent}
          />

          <section className="ctrl-glass rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-white">
              Global Paired Devices Governance ({allDevices.length})
            </h2>
            {allDevices.length === 0 ? (
              <p className="text-xs text-slate-400">
                No paired devices across the platform yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {allDevices.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {d.deviceName} ({d.kind})
                      </p>
                      <p className="text-slate-400 truncate">
                        Owner: {d.ownerName} ({d.ownerAccountKey})
                      </p>
                      <p className="font-mono text-[11px] text-[#00E5FF] mt-0.5">
                        {d.isOnline ? 'Online' : 'Offline'} · Apps:{' '}
                        {d.apps?.length || 0} ·{' '}
                        {d.locked ? 'LOCKED' : 'Unlocked'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleDeviceLock(d)}
                        className="rounded-lg border border-white/12 px-2.5 py-1.5 text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                        title={d.locked ? 'Unlock Device' : 'Lock Device'}
                      >
                        {d.locked ? (
                          <Unlock className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleKillDevice(d.id)}
                        className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                        title="Disconnect Device"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="ctrl-glass rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-300" />
              <span>Global Anti-Hijack Security Audit Log</span>
            </h2>
            {securityEvents.length === 0 ? (
              <p className="text-xs text-slate-400">
                No security violation events recorded.
              </p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {securityEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-lg border border-white/8 bg-[#07101F] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                  >
                    <div>
                      <span className="font-mono text-amber-300 mr-2">
                        [{ev.type}]
                      </span>
                      <span className="text-slate-200">{ev.detail}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

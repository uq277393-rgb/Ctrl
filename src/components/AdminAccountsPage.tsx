import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  RefreshCw,
  Calendar,
  Clock,
  Mail,
  FolderKanban,
  KeyRound,
  Cpu,
  Shield,
  CheckSquare,
  StickyNote,
  Workflow,
  Globe,
  Activity,
  Trash2,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import type {
  AdminAccountRecord,
  AdminAccountWorkspaceSnapshot,
  InAppViewerTarget,
  MembershipPlanId,
} from '../types';
import {
  fetchAllUsersFromFirestore,
  type FirestoreUserProfileRecord,
} from '../firebase';
import { apiFetch, readApiJson } from '../utils/api';

export interface AccountGovernanceEntry {
  tier: 'local' | 'member';
  status: 'active' | 'suspended';
  planId?: MembershipPlanId;
  organizationName?: string;
  pricePkr?: number;
  expiresAt?: string;
  source?: string;
}

interface AdminAccountsPageProps {
  adminEmail: string;
  getAdminToken: () => Promise<string | null>;
  onOpenInApp?: (target: InAppViewerTarget) => void;
  memberships?: Record<string, AccountGovernanceEntry>;
  onChangeMembership?: (
    accountKey: string,
    uid: string | undefined,
    tier: 'local' | 'member',
    status: 'active' | 'suspended',
    planId?: MembershipPlanId,
    organizationName?: string
  ) => Promise<void>;
}

type InspectorTab = 'overview' | 'accounts-emails' | 'work' | 'systems-logs';
type SourceFilter = 'all' | 'google' | 'operator';

const EMPTY_WORKSPACE: AdminAccountWorkspaceSnapshot = {
  tasks: [],
  notes: [],
  projects: [],
  accounts: [],
  emails: [],
  vaultItems: [],
  devices: [],
  workflows: [],
  connectors: [],
  auditLogs: [],
  completedModuleIds: [],
};

function formatDateTime(value?: string): string {
  if (!value) return 'Not recorded';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDateOnly(value?: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function mergeAccountLists(
  serverAccounts: AdminAccountRecord[],
  firestoreUsers: FirestoreUserProfileRecord[]
): AdminAccountRecord[] {
  const byKey = new Map<string, AdminAccountRecord>();
  const uidToKey = new Map<string, string>();

  for (const acc of serverAccounts) {
    byKey.set(acc.accountKey, acc);
    if (acc.uid) {
      uidToKey.set(acc.uid, acc.accountKey);
    }
  }

  for (const fsUser of firestoreUsers) {
    const existingKey =
      uidToKey.get(fsUser.uid) || `uid:${fsUser.uid}`;
    const existing = byKey.get(existingKey);

    if (existing) {
      byKey.set(existingKey, {
        ...existing,
        email: existing.email || fsUser.email,
        displayName: existing.displayName || fsUser.displayName || 'User',
        providerId: existing.providerId || fsUser.providerId || 'google.com',
        accountCreatedAt:
          fsUser.accountCreatedAt ||
          fsUser.createdAt ||
          existing.accountCreatedAt,
        lastLoginAt:
          fsUser.lastLoginAt &&
          fsUser.lastLoginAt > existing.lastLoginAt
            ? fsUser.lastLoginAt
            : existing.lastLoginAt,
      });
    } else {
      byKey.set(existingKey, {
        accountKey: existingKey,
        authMode: 'google',
        uid: fsUser.uid,
        email: fsUser.email,
        displayName: fsUser.displayName || fsUser.email || 'Google User',
        providerId: fsUser.providerId || 'google.com',
        platform: 'Cloud Profile',
        accountCreatedAt: fsUser.accountCreatedAt || fsUser.createdAt || '',
        firstSeenAt: fsUser.createdAt || '',
        lastLoginAt: fsUser.lastLoginAt || fsUser.createdAt || '',
        lastActiveAt: fsUser.lastLoginAt || fsUser.createdAt || '',
        workspace: EMPTY_WORKSPACE,
      });
    }
  }

  return Array.from(byKey.values()).sort((a, b) =>
    (b.lastActiveAt || b.lastLoginAt || '').localeCompare(
      a.lastActiveAt || a.lastLoginAt || ''
    )
  );
}

export const AdminAccountsPage: React.FC<AdminAccountsPageProps> = ({
  adminEmail,
  getAdminToken,
  onOpenInApp,
  memberships,
  onChangeMembership,
}) => {
  const [accounts, setAccounts] = useState<AdminAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<SourceFilter>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const loadAllAccounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getAdminToken();
      let serverList: AdminAccountRecord[] = [];
      let firestoreList: FirestoreUserProfileRecord[] = [];

      if (token) {
        const res = await apiFetch('/api/admin/accounts', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await readApiJson<{
          ok?: boolean;
          error?: string;
          accounts?: AdminAccountRecord[];
        }>(res);
        if (res.ok && data.ok && Array.isArray(data.accounts)) {
          serverList = data.accounts;
        } else if (!res.ok || !data.ok) {
          setError(data.error || 'Unable to load account records from server.');
        }
      }

      try {
        firestoreList = await fetchAllUsersFromFirestore();
      } catch {
        // Non-blocking if Firestore list permission has not been deployed yet
      }

      const merged = mergeAccountLists(serverList, firestoreList);
      setAccounts(merged);
      setSelectedKey((prev) => {
        if (prev && merged.some((a) => a.accountKey === prev)) return prev;
        return merged[0]?.accountKey ?? null;
      });
    } catch {
      setError('Failed to load account directory.');
    } finally {
      setLoading(false);
    }
  }, [getAdminToken]);

  useEffect(() => {
    void loadAllAccounts();
  }, [loadAllAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (filter !== 'all' && acc.authMode !== filter) return false;
      if (!q) return true;
      return (
        acc.displayName.toLowerCase().includes(q) ||
        (acc.email || '').toLowerCase().includes(q) ||
        (acc.uid || '').toLowerCase().includes(q) ||
        acc.accountKey.toLowerCase().includes(q) ||
        acc.platform.toLowerCase().includes(q)
      );
    });
  }, [accounts, filter, search]);

  const selectedAccount = useMemo(
    () =>
      filteredAccounts.find((a) => a.accountKey === selectedKey) ||
      accounts.find((a) => a.accountKey === selectedKey) ||
      null,
    [accounts, filteredAccounts, selectedKey]
  );

  const stats = useMemo(() => {
    const googleCount = accounts.filter((a) => a.authMode === 'google').length;
    const operatorCount = accounts.filter(
      (a) => a.authMode === 'operator'
    ).length;
    const totalProjects = accounts.reduce(
      (sum, a) => sum + a.workspace.projects.length,
      0
    );
    const totalLinkedAccounts = accounts.reduce(
      (sum, a) => sum + a.workspace.accounts.length,
      0
    );
    return {
      total: accounts.length,
      googleCount,
      operatorCount,
      totalProjects,
      totalLinkedAccounts,
    };
  }, [accounts]);

  const handleDeleteRecord = async (accountKey: string) => {
    const token = await getAdminToken();
    if (!token) return;
    setDeletingKey(accountKey);
    try {
      const res = await apiFetch(
        `/api/admin/accounts/${encodeURIComponent(accountKey)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await readApiJson<{ ok?: boolean }>(res);
      if (res.ok && data.ok) {
        setConfirmDeleteKey(null);
        await loadAllAccounts();
      }
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-[#00E5FF] mb-1">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ADMIN ACCOUNTS DIRECTORY · {adminEmail}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Accounts &amp; Workspace Inspector
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Visit every signed-in account and operator workspace with full
            dates, registered platform accounts, emails, projects, and logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAllAccounts()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/15 px-4 py-2.5 text-sm font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{loading ? 'Refreshing...' : 'Refresh Directory'}</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="ctrl-glass rounded-2xl p-4">
          <p className="text-xs text-slate-400">Total Accounts</p>
          <p className="mt-1 text-2xl font-semibold text-white tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="ctrl-glass rounded-2xl p-4">
          <p className="text-xs text-slate-400">Google Accounts</p>
          <p className="mt-1 text-2xl font-semibold text-[#00E5FF] tabular-nums">
            {stats.googleCount}
          </p>
        </div>
        <div className="ctrl-glass rounded-2xl p-4">
          <p className="text-xs text-slate-400">Operator Sessions</p>
          <p className="mt-1 text-2xl font-semibold text-[#7B61FF] tabular-nums">
            {stats.operatorCount}
          </p>
        </div>
        <div className="ctrl-glass rounded-2xl p-4">
          <p className="text-xs text-slate-400">Synced Items</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-400 tabular-nums">
            {stats.totalProjects + stats.totalLinkedAccounts}
          </p>
          <p className="text-[11px] text-slate-500">
            {stats.totalProjects} projects · {stats.totalLinkedAccounts} linked logins
          </p>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* Split Directory & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Accounts List */}
        <section className="lg:col-span-4 ctrl-glass rounded-2xl p-4 space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, UID..."
              aria-label="Search accounts"
              className="w-full rounded-xl bg-[#07101F] border border-white/10 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>

          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#07101F] border border-white/8"
            role="group"
            aria-label="Filter account type"
          >
            {(
              [
                ['all', 'All'],
                ['google', 'Google'],
                ['operator', 'Operator'],
              ] as [SourceFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filter === key
                    ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading && accounts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Loading accounts...
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No matching accounts recorded yet.
            </div>
          ) : (
            <ul className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredAccounts.map((acc) => {
                const isSelected = selectedAccount?.accountKey === acc.accountKey;
                return (
                  <li key={acc.accountKey}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKey(acc.accountKey);
                        setConfirmDeleteKey(null);
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10'
                          : 'border-white/8 bg-[#07101F]/70 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {acc.displayName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {acc.email || `Operator · ${acc.platform}`}
                          </p>
                        </div>
                        <ChevronRight
                          className={`h-4 w-4 shrink-0 mt-0.5 ${
                            isSelected ? 'text-[#00E5FF]' : 'text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span
                          className={`font-mono ${
                            acc.authMode === 'google'
                              ? 'text-[#00E5FF]'
                              : 'text-[#7B61FF]'
                          }`}
                        >
                          {acc.authMode === 'google' ? 'Google Auth' : 'Local Operator'}
                        </span>
                        {(() => {
                          const govKey = acc.uid ? `fb_${acc.uid}` : acc.accountKey;
                          const gov = memberships?.[govKey];
                          if (gov?.status === 'suspended') {
                            return <span className="font-mono text-rose-400">SUSPENDED</span>;
                          }
                          if (gov?.tier === 'member') {
                            return (
                              <span className="font-mono text-emerald-400">
                                {gov.planId === 'company_yearly'
                                  ? 'CO · 50k/yr'
                                  : gov.planId === 'company_monthly'
                                    ? 'CO · 5k/mo'
                                    : gov.planId === 'personal_yearly'
                                      ? 'PRO · 25k/yr'
                                      : 'PRO · 1,299/mo'}
                              </span>
                            );
                          }
                          return (
                            <span className="tabular-nums">
                              Created {formatDateOnly(acc.accountCreatedAt)}
                            </span>
                          );
                        })()}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Detailed Account Inspector */}
        <section className="lg:col-span-8 ctrl-glass rounded-2xl p-5 sm:p-6 space-y-5">
          {!selectedAccount ? (
            <div className="py-16 text-center space-y-2">
              <Users
                className="h-8 w-8 text-[#00E5FF] mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-200">
                Select an account on the left to inspect all details and dates.
              </p>
            </div>
          ) : (
            <>
              {/* Account Header */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-4 border-b border-white/10">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="text-[#00E5FF]">
                      {selectedAccount.authMode === 'google'
                        ? 'GOOGLE ACCOUNT'
                        : 'OPERATOR ACCOUNT'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400">
                      {selectedAccount.providerId}
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold text-white break-words">
                    {selectedAccount.displayName}
                  </h2>
                  <p className="text-xs text-slate-300 break-all">
                    {selectedAccount.email || 'No email attached (local name session)'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 break-all">
                    ID: {selectedAccount.uid || selectedAccount.accountKey}
                  </p>
                </div>

                {selectedAccount.email?.toLowerCase() !==
                  adminEmail.toLowerCase() && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onChangeMembership && (() => {
                      const govKey = selectedAccount.uid
                        ? `fb_${selectedAccount.uid}`
                        : selectedAccount.accountKey;
                      const gov = memberships?.[govKey];
                      const curTier = gov?.tier || 'local';
                      const curPlanId: MembershipPlanId =
                        curTier === 'member'
                          ? gov?.planId || 'personal_monthly'
                          : 'free_local';
                      const curStatus = gov?.status || 'active';
                      return (
                        <>
                          <select
                            aria-label="Select membership plan for user"
                            value={curPlanId}
                            onChange={(e) => {
                              const nextPlan = e.target.value as MembershipPlanId;
                              const nextTier =
                                nextPlan === 'free_local' ? 'local' : 'member';
                              void onChangeMembership(
                                govKey,
                                selectedAccount.uid,
                                nextTier,
                                curStatus,
                                nextPlan,
                                gov?.organizationName
                              );
                            }}
                            className="rounded-xl border border-[#00E5FF]/35 bg-[#07101F] px-3 py-2 text-xs font-medium text-[#00E5FF] outline-none cursor-pointer"
                          >
                            <option value="free_local">
                              OFF · Local Free (Mobile Only)
                            </option>
                            <option value="personal_monthly">
                              ON · Personal Pro (1,299/mo)
                            </option>
                            <option value="personal_yearly">
                              ON · Personal Pro (25k/yr)
                            </option>
                            <option value="company_monthly">
                              ON · Company Enterprise (5k/mo)
                            </option>
                            <option value="company_yearly">
                              ON · Company Enterprise (50k/yr)
                            </option>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              void onChangeMembership(
                                govKey,
                                selectedAccount.uid,
                                curTier === 'member' ? 'local' : 'member',
                                curStatus,
                                curTier === 'member'
                                  ? 'free_local'
                                  : 'personal_monthly',
                                gov?.organizationName
                              )
                            }
                            className={`rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                              curTier === 'member'
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                            }`}
                          >
                            {curTier === 'member'
                              ? 'Membership ON (Turn OFF)'
                              : 'Turn Membership ON'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void onChangeMembership(
                                govKey,
                                selectedAccount.uid,
                                curTier,
                                curStatus === 'suspended' ? 'active' : 'suspended',
                                curPlanId,
                                gov?.organizationName
                              )
                            }
                            className={`rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                              curStatus === 'suspended'
                                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-[#07101F] text-slate-300 hover:border-amber-500/40 hover:text-amber-300'
                            }`}
                          >
                            {curStatus === 'suspended'
                              ? 'Suspended (Activate)'
                              : 'Suspend Account'}
                          </button>
                        </>
                      );
                    })()}

                    {confirmDeleteKey === selectedAccount.accountKey ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleDeleteRecord(selectedAccount.accountKey)
                          }
                          disabled={deletingKey === selectedAccount.accountKey}
                          className="rounded-lg bg-rose-500/20 border border-rose-500/40 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                        >
                          {deletingKey === selectedAccount.accountKey
                            ? 'Removing...'
                            : 'Confirm Remove'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteKey(selectedAccount.accountKey)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#07101F] px-3 py-2 text-xs text-slate-300 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove Record</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Exact Dates Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Calendar className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
                    <span>Account Created Date</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-white tabular-nums">
                    {formatDateTime(selectedAccount.accountCreatedAt)}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-[#7B61FF]" aria-hidden="true" />
                    <span>First Seen in CTRL</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-white tabular-nums">
                    {formatDateTime(selectedAccount.firstSeenAt)}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Last Login Date</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-white tabular-nums">
                    {formatDateTime(selectedAccount.lastLoginAt)}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Activity className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
                    <span>Last Active Sync</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-white tabular-nums">
                    {formatDateTime(selectedAccount.lastActiveAt)}
                  </p>
                </div>
              </div>

              {/* Inspector Sub-Tabs */}
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#07101F] border border-white/8 w-fit">
                {(
                  [
                    ['overview', 'Overview & Metadata'],
                    [
                      'accounts-emails',
                      `Accounts (${selectedAccount.workspace.accounts.length}) & Emails (${selectedAccount.workspace.emails.length})`,
                    ],
                    [
                      'work',
                      `Projects (${selectedAccount.workspace.projects.length}), Tasks & Notes`,
                    ],
                    [
                      'systems-logs',
                      `Vault, Devices & Logs (${selectedAccount.workspace.auditLogs.length})`,
                    ],
                  ] as [InspectorTab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInspectorTab(id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      inspectorTab === id
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Overview */}
              {inspectorTab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
                      <span className="text-slate-400">Platform</span>
                      <p className="mt-1 font-mono text-white">
                        {selectedAccount.platform}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
                      <span className="text-slate-400">Account Key</span>
                      <p className="mt-1 font-mono text-white truncate">
                        {selectedAccount.accountKey}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#07101F] p-3.5">
                      <span className="text-slate-400">Cyber Lessons Done</span>
                      <p className="mt-1 font-mono text-[#00E5FF]">
                        {selectedAccount.workspace.completedModuleIds.length} module(s)
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                    {[
                      ['Accounts', selectedAccount.workspace.accounts.length],
                      ['Emails', selectedAccount.workspace.emails.length],
                      ['Projects', selectedAccount.workspace.projects.length],
                      ['Tasks', selectedAccount.workspace.tasks.length],
                      ['Notes', selectedAccount.workspace.notes.length],
                      ['Vault Items', selectedAccount.workspace.vaultItems.length],
                      ['Devices', selectedAccount.workspace.devices.length],
                      ['Workflows', selectedAccount.workspace.workflows.length],
                      ['Connectors', selectedAccount.workspace.connectors.length],
                      ['Audit Logs', selectedAccount.workspace.auditLogs.length],
                    ].map(([label, count]) => (
                      <div
                        key={String(label)}
                        className="rounded-xl border border-white/8 bg-[#07101F]/70 p-3"
                      >
                        <p className="text-lg font-semibold text-white tabular-nums">
                          {count}
                        </p>
                        <p className="text-[11px] text-slate-400">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 2: Registered Platform Accounts & Emails */}
              {inspectorTab === 'accounts-emails' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                      <span>Registered Platform Accounts</span>
                    </h3>
                    {selectedAccount.workspace.accounts.length === 0 ? (
                      <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                        No platform accounts saved in this workspace.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {selectedAccount.workspace.accounts.map((acc) => (
                          <div
                            key={acc.id}
                            className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-2 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-semibold text-white">
                                  {acc.service}
                                </p>
                                <p className="text-[11px] font-mono text-[#00E5FF]">
                                  {acc.category} ·{' '}
                                  {acc.twoFactorEnabled ? '2FA On' : '2FA Off'}
                                </p>
                              </div>
                              {acc.loginUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenInApp?.({
                                      title: acc.service,
                                      url: acc.loginUrl,
                                      category: `${acc.category} Portal`,
                                      description: `User identifier: ${acc.identifier}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-[#00E5FF] hover:border-[#00E5FF]/40 cursor-pointer"
                                >
                                  <span>Inspect</span>
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                            <p className="font-mono text-slate-200 break-all">
                              {acc.identifier}
                            </p>
                            {acc.notes && (
                              <p className="text-slate-400">{acc.notes}</p>
                            )}
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              Added {formatDateTime(acc.createdAt)} ·{' '}
                              {acc.hasSecret ? 'Credential stored' : 'No secret stored'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Mail className="h-4 w-4 text-[#7B61FF]" aria-hidden="true" />
                      <span>Emails &amp; Follow-Ups</span>
                    </h3>
                    {selectedAccount.workspace.emails.length === 0 ? (
                      <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                        No email records saved in this workspace.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {selectedAccount.workspace.emails.map((em) => (
                          <li
                            key={em.id}
                            className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-white">
                                {em.subject}
                              </span>
                              <span className="font-mono text-[#00E5FF]">
                                {em.folder}
                              </span>
                            </div>
                            <p className="text-slate-400">
                              To: <span className="text-slate-200">{em.to}</span> ·
                              Updated {formatDateTime(em.updatedAt)}
                            </p>
                            {em.body && (
                              <p className="text-slate-300 whitespace-pre-wrap leading-relaxed pt-1 border-t border-white/6">
                                {em.body}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: Projects, Tasks & Notes */}
              {inspectorTab === 'work' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <FolderKanban className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                      <span>Projects &amp; Milestones</span>
                    </h3>
                    {selectedAccount.workspace.projects.length === 0 ? (
                      <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                        No projects created in this workspace.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {selectedAccount.workspace.projects.map((proj) => {
                          const done = proj.milestones.filter((m) => m.done).length;
                          return (
                            <div
                              key={proj.id}
                              className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-2 text-xs"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold text-white">
                                    {proj.name}
                                  </p>
                                  <p className="text-slate-400">
                                    {proj.category} · Status:{' '}
                                    <span className="text-[#00E5FF]">
                                      {proj.status}
                                    </span>
                                    {proj.deadline ? ` · Due ${proj.deadline}` : ''}
                                  </p>
                                </div>
                                {proj.url && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenInApp?.({
                                        title: proj.name,
                                        url: proj.url,
                                        category: proj.category,
                                        description: proj.description,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#00E5FF] hover:border-[#00E5FF]/40 cursor-pointer"
                                  >
                                    <span>Open Inside CTRL</span>
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                              {proj.description && (
                                <p className="text-slate-300">{proj.description}</p>
                              )}
                              <p className="text-[11px] text-slate-400 font-mono">
                                Milestones: {done}/{proj.milestones.length} · Created{' '}
                                {formatDateTime(proj.createdAt)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <CheckSquare className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        <span>Tasks ({selectedAccount.workspace.tasks.length})</span>
                      </h3>
                      {selectedAccount.workspace.tasks.length === 0 ? (
                        <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                          No tasks recorded.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedAccount.workspace.tasks.map((t) => (
                            <li
                              key={t.id}
                              className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <span
                                className={
                                  t.completed
                                    ? 'line-through text-slate-500'
                                    : 'text-slate-200'
                                }
                              >
                                {t.text}
                              </span>
                              <span className="text-[11px] text-slate-500 shrink-0">
                                {formatDateOnly(t.createdAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <StickyNote className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        <span>Notes ({selectedAccount.workspace.notes.length})</span>
                      </h3>
                      {selectedAccount.workspace.notes.length === 0 ? (
                        <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                          No notes recorded.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedAccount.workspace.notes.map((n) => (
                            <li
                              key={n.id}
                              className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs space-y-1"
                            >
                              {n.title && (
                                <p className="font-semibold text-white">
                                  {n.title}
                                </p>
                              )}
                              <p className="text-slate-200 break-words">
                                {n.text}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {formatDateTime(n.createdAt)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Vault Metadata, Devices, Automation, Connectors & Logs */}
              {inspectorTab === 'systems-logs' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Shield className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                        <span>
                          Vault Entries ({selectedAccount.workspace.vaultItems.length})
                        </span>
                      </h3>
                      {selectedAccount.workspace.vaultItems.length === 0 ? (
                        <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                          No Vault entries.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedAccount.workspace.vaultItems.map((v) => (
                            <li
                              key={v.id}
                              className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <div>
                                <p className="text-slate-200 font-medium">
                                  {v.title}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {v.category} ·{' '}
                                  {v.encrypted ? 'AES-256-GCM Encrypted' : 'Standard'}
                                </p>
                              </div>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {formatDateOnly(v.createdAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-[#7B61FF]" aria-hidden="true" />
                        <span>
                          Registered Devices ({selectedAccount.workspace.devices.length})
                        </span>
                      </h3>
                      {selectedAccount.workspace.devices.length === 0 ? (
                        <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                          No local devices registered.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedAccount.workspace.devices.map((d) => (
                            <li
                              key={d.id}
                              className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-white">
                                  {d.name} ({d.kind})
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {d.os}
                                </span>
                              </div>
                              {d.notes && (
                                <p className="text-slate-400 font-mono text-[11px]">
                                  {d.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Workflow className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        <span>
                          Workflows ({selectedAccount.workspace.workflows.length})
                        </span>
                      </h3>
                      {selectedAccount.workspace.workflows.length === 0 ? (
                        <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                          No automation workflows.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedAccount.workspace.workflows.map((w) => (
                            <li
                              key={w.id}
                              className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <span className="text-slate-200">{w.name}</span>
                              <span className="font-mono text-[11px] text-[#00E5FF]">
                                {w.trigger} · {w.steps.length} step(s)
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Globe className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                        <span>
                          API Connectors ({selectedAccount.workspace.connectors.length})
                        </span>
                      </h3>
                      {selectedAccount.workspace.connectors.length === 0 ? (
                        <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                          No API connectors registered.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedAccount.workspace.connectors.map((c) => (
                            <li
                              key={c.id}
                              className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <span className="text-slate-200 truncate">
                                {c.name} ({c.method})
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {c.lastStatus ? `HTTP ${c.lastStatus}` : 'Ready'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Audit Logs */}
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Activity className="h-4 w-4 text-[#7B61FF]" aria-hidden="true" />
                      <span>
                        Recent Activity &amp; Audit Logs (
                        {selectedAccount.workspace.auditLogs.length})
                      </span>
                    </h3>
                    {selectedAccount.workspace.auditLogs.length === 0 ? (
                      <p className="text-xs text-slate-400 rounded-xl border border-white/8 bg-[#07101F] p-4">
                        No audit events logged yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {selectedAccount.workspace.auditLogs.map((log) => (
                          <li
                            key={log.id}
                            className="rounded-lg border border-white/8 bg-[#07101F] px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-[#00E5FF] mr-2">
                                {log.action}
                              </span>
                              <span className="text-slate-300 break-words">
                                {log.detail}
                              </span>
                            </div>
                            <time className="text-[11px] text-slate-500 tabular-nums shrink-0">
                              {formatDateTime(log.timestamp)}
                            </time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};

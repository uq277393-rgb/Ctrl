export type SavedAccountProvider = 'password' | 'google.com' | 'local';

export interface SavedDeviceAccount {
  key: string;
  uid?: string | null;
  email?: string | null;
  displayName: string;
  providerId: SavedAccountProvider;
  avatarUrl?: string | null;
  lastUsedAt: string;
}

export interface LocalWorkspaceSnapshot {
  tasks: unknown[];
  notes: unknown[];
  projects: unknown[];
  accounts: unknown[];
  emails: unknown[];
  vaultItems: unknown[];
  devices: unknown[];
  workflows: unknown[];
  connectors: unknown[];
  auditLogs: unknown[];
  completedModuleIds: string[];
  savedAt: string;
}

const SAVED_ACCOUNTS_KEY = 'ctrl_saved_accounts_v1';
const WORKSPACE_SNAP_PREFIX = 'ctrl_ws_snap_v1_';
const ACTIVE_ACCOUNT_SCOPE_KEY = 'ctrl_active_ws_scope_v1';
const MAX_SAVED_ACCOUNTS = 12;

export function buildAccountScopeKey(
  uid?: string | null,
  email?: string | null,
  userName?: string | null
): string {
  if (uid && uid.trim()) {
    return `uid_${uid.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;
  }
  if (email && email.trim()) {
    return `em_${email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 64)}`;
  }
  const cleanName = (userName || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48);
  return cleanName ? `local_${cleanName}` : 'local_default';
}

export function normalizeProviderId(
  rawProvider?: string | null,
  hasFirebaseUser?: boolean
): SavedAccountProvider {
  if (rawProvider === 'password') return 'password';
  if (rawProvider === 'google.com') return 'google.com';
  return hasFirebaseUser ? 'google.com' : 'local';
}

export function readSavedAccounts(): SavedDeviceAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedDeviceAccount =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.key === 'string' &&
          typeof item.displayName === 'string'
      )
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

function writeSavedAccounts(list: SavedDeviceAccount[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SAVED_ACCOUNTS_KEY,
      JSON.stringify(list.slice(0, MAX_SAVED_ACCOUNTS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertSavedAccount(entry: {
  uid?: string | null;
  email?: string | null;
  displayName: string;
  providerId: SavedAccountProvider;
  avatarUrl?: string | null;
}): SavedDeviceAccount[] {
  const key = buildAccountScopeKey(entry.uid, entry.email, entry.displayName);
  const existing = readSavedAccounts();
  const prevMatch = existing.find(
    (a) =>
      a.key === key ||
      (entry.email &&
        a.email &&
        a.email.toLowerCase() === entry.email.toLowerCase())
  );
  const nextItem: SavedDeviceAccount = {
    key,
    uid: entry.uid ?? prevMatch?.uid ?? null,
    email: entry.email ? entry.email.trim().toLowerCase() : prevMatch?.email ?? null,
    displayName: entry.displayName.trim().slice(0, 80) || 'Operator',
    providerId: entry.providerId,
    avatarUrl: entry.avatarUrl ?? prevMatch?.avatarUrl ?? null,
    lastUsedAt: new Date().toISOString(),
  };
  const filtered = existing.filter(
    (a) =>
      a.key !== key &&
      !(
        nextItem.email &&
        a.email &&
        a.email.toLowerCase() === nextItem.email.toLowerCase()
      )
  );
  const updated = [nextItem, ...filtered].slice(0, MAX_SAVED_ACCOUNTS);
  writeSavedAccounts(updated);
  return updated;
}

export function removeSavedAccount(key: string): SavedDeviceAccount[] {
  const updated = readSavedAccounts().filter((a) => a.key !== key);
  writeSavedAccounts(updated);
  return updated;
}

export function readActiveWorkspaceScope(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(ACTIVE_ACCOUNT_SCOPE_KEY) || '';
  } catch {
    return '';
  }
}

export function writeActiveWorkspaceScope(scopeKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (!scopeKey) {
      window.localStorage.removeItem(ACTIVE_ACCOUNT_SCOPE_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_ACCOUNT_SCOPE_KEY, scopeKey);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveWorkspaceSnapshot(
  scopeKey: string,
  snapshot: Omit<LocalWorkspaceSnapshot, 'savedAt'>
): void {
  if (typeof window === 'undefined' || !scopeKey) return;
  try {
    const payload: LocalWorkspaceSnapshot = {
      ...snapshot,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      `${WORKSPACE_SNAP_PREFIX}${scopeKey}`,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWorkspaceSnapshot(
  scopeKey: string
): LocalWorkspaceSnapshot | null {
  if (typeof window === 'undefined' || !scopeKey) return null;
  try {
    const raw = window.localStorage.getItem(`${WORKSPACE_SNAP_PREFIX}${scopeKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      emails: Array.isArray(parsed.emails) ? parsed.emails : [],
      vaultItems: Array.isArray(parsed.vaultItems) ? parsed.vaultItems : [],
      devices: Array.isArray(parsed.devices) ? parsed.devices : [],
      workflows: Array.isArray(parsed.workflows) ? parsed.workflows : [],
      connectors: Array.isArray(parsed.connectors) ? parsed.connectors : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      completedModuleIds: Array.isArray(parsed.completedModuleIds)
        ? parsed.completedModuleIds.filter((x): x is string => typeof x === 'string')
        : [],
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

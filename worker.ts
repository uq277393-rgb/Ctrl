import firebaseConfig from './firebase-applet-config.json';

interface CfSqlCursor {
  toArray(): Array<Record<string, unknown>>;
}

interface CfSqlStorage {
  exec(query: string, ...bindings: unknown[]): CfSqlCursor;
}

interface CfDurableStorage {
  sql: CfSqlStorage;
  setAlarm(scheduledTime: number | Date): Promise<void>;
}

interface CfDurableObjectState {
  storage: CfDurableStorage;
  blockConcurrencyWhile<T>(cb: () => Promise<T>): Promise<T>;
}

interface CfDurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

interface CfDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): CfDurableObjectStub;
}

interface CfAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface CfWebSocket {
  accept(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (event: { data?: unknown }) => void): void;
  readyState: number;
}

declare const WebSocketPair: {
  new (): { 0: CfWebSocket; 1: CfWebSocket };
};

export interface Env {
  CTRL_STATE: CfDurableObjectNamespace;
  ASSETS?: CfAssetsFetcher;
  APP_URL?: string;
  BACKEND_URL?: string;
  CTRL_SESSION_SECRET?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_WEBHOOK_VERIFY_TOKEN?: string;
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_OWNER_ACCOUNT_KEY?: string;
}

const FIREBASE_PROJECT_ID = firebaseConfig.projectId || 'circular-well-q01dl';
const ADMIN_EMAIL = 'qzohaib489@gmail.com';
const WS_OPEN = 1;

// --- CRYPTO & JWT HELPERS (WEB CRYPTO) ---
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function randomUuid(): string {
  return crypto.randomUUID();
}

function randomHex(bytesLen: number): string {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomPin6(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || !a.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSignHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeJwtPart<T>(segment: string): T | null {
  try {
    return JSON.parse(decoder.decode(base64UrlToUint8Array(segment))) as T;
  } catch {
    return null;
  }
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: GoogleJwk[]; expiresAt: number } | null = null;

async function getFirebasePublicKeys(forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && cachedJwks && Date.now() < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    return cachedJwks?.keys || [];
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  const body = (await resp.json()) as { keys?: GoogleJwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  cachedJwks = { keys, expiresAt: Date.now() + ttlMs };
  return keys;
}

async function verifyFirebaseIdToken(token: string): Promise<{
  ok: boolean;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
}> {
  if (!token || token.split('.').length !== 3) return { ok: false };
  const [headerB64, payloadB64, sigB64] = token.split('.');
  const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeJwtPart<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return { ok: false };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    !payload.sub ||
    typeof payload.sub !== 'string' ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    typeof payload.auth_time !== 'number' ||
    payload.auth_time > nowSec + 300
  ) {
    return { ok: false };
  }

  try {
    let keys = await getFirebasePublicKeys();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await getFirebasePublicKeys(true);
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) return { ok: false };

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64UrlToUint8Array(sigB64);
    const signedInput = encoder.encode(`${headerB64}.${payloadB64}`);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes as unknown as BufferSource,
      signedInput
    );
    if (!valid) return { ok: false };

    return {
      ok: true,
      uid: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return { ok: false };
  }
}

// --- DOMAIN TYPES ---
type DeviceKind = 'Mobile' | 'Desktop' | 'Laptop' | 'Server';
type RemoteCommandType =
  | 'alert'
  | 'vibrate'
  | 'open-url'
  | 'clipboard-push'
  | 'launch-app'
  | 'ring-siren'
  | 'screen-flash'
  | 'request-location';

interface MobileAppEntry {
  id: string;
  name: string;
  packageOrUri: string;
  category: 'Social' | 'Media' | 'Communication' | 'Utility' | 'Browser' | 'Custom';
  platform: string;
  source: 'preset' | 'user' | 'android-bridge';
}

interface RemoteCommand {
  id: string;
  type: RemoteCommandType;
  title: string;
  payload: string;
  status: 'queued' | 'delivered' | 'executed';
  createdAt: string;
  executedAt?: string;
}

interface EnrolledDevice {
  id: string;
  ownerAccountKey: string;
  ownerEmail?: string;
  deviceTokenHash: string;
  deviceName: string;
  ownerName: string;
  kind: DeviceKind;
  platform: string;
  cpuCores: string;
  memoryInfo: string;
  viewport: string;
  battery: string;
  networkInfo?: string;
  locked?: boolean;
  strictConfirm?: boolean;
  apps?: MobileAppEntry[];
  lastLocation?: {
    lat: number;
    lng: number;
    accuracy: number;
    updatedAt: string;
  };
  enrolledAt: string;
  lastSeen: string;
  commands: RemoteCommand[];
}

interface InviteRecord {
  id: string;
  tokenHash: string;
  ownerAccountKey?: string;
  ownerName?: string;
  ownerEmail?: string;
  pinSalt?: string;
  pinHash?: string;
  failedAttempts?: number;
  scope?: 'personal' | 'admin';
  label: string;
  singleUse: boolean;
  usedCount: number;
  revoked: boolean;
  createdAt: string;
  expiresAt: string;
}

interface ConnectRequestRecord {
  id: string;
  ownerAccountKey: string;
  ownerEmail?: string;
  ownerName: string;
  requesterSessionId: string;
  requesterDeviceLabel: string;
  requesterMode: 'desktop' | 'mobile';
  targetMode: 'any' | 'desktop' | 'mobile';
  verificationCode: string;
  status: 'pending' | 'approved' | 'declined' | 'expired';
  deviceId?: string;
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string;
}

interface StoreData {
  invites: InviteRecord[];
  devices: EnrolledDevice[];
  connectRequests?: ConnectRequestRecord[];
}

type StoredTier = 'local' | 'member';
type AccountStatus = 'active' | 'suspended';
type MembershipPlanId =
  | 'free_local'
  | 'personal_monthly'
  | 'personal_yearly'
  | 'company_monthly'
  | 'company_yearly'
  | 'admin_verified';
type BillingCycle = 'none' | 'monthly' | 'yearly';
type CustomerSegment = 'local' | 'company';

interface PlanCatalogItem {
  id: MembershipPlanId;
  label: string;
  tier: StoredTier;
  customerSegment: CustomerSegment;
  billingCycle: BillingCycle;
  pricePkr: number;
  durationDays: number;
  maxDevices: number;
}

const MEMBERSHIP_PLAN_CATALOG: Record<
  Exclude<MembershipPlanId, 'admin_verified'>,
  PlanCatalogItem
> = {
  free_local: {
    id: 'free_local',
    label: 'Local Free (Mobile Only)',
    tier: 'local',
    customerSegment: 'local',
    billingCycle: 'none',
    pricePkr: 0,
    durationDays: 0,
    maxDevices: 2,
  },
  personal_monthly: {
    id: 'personal_monthly',
    label: 'Personal Pro Monthly',
    tier: 'member',
    customerSegment: 'local',
    billingCycle: 'monthly',
    pricePkr: 1299,
    durationDays: 30,
    maxDevices: 10,
  },
  personal_yearly: {
    id: 'personal_yearly',
    label: 'Personal Pro Yearly',
    tier: 'member',
    customerSegment: 'local',
    billingCycle: 'yearly',
    pricePkr: 25000,
    durationDays: 365,
    maxDevices: 10,
  },
  company_monthly: {
    id: 'company_monthly',
    label: 'Company Enterprise Monthly',
    tier: 'member',
    customerSegment: 'company',
    billingCycle: 'monthly',
    pricePkr: 5000,
    durationDays: 30,
    maxDevices: 50,
  },
  company_yearly: {
    id: 'company_yearly',
    label: 'Company Enterprise Yearly',
    tier: 'member',
    customerSegment: 'company',
    billingCycle: 'yearly',
    pricePkr: 50000,
    durationDays: 365,
    maxDevices: 50,
  },
};

function resolvePlanCatalog(rawId: unknown, fallbackTier: StoredTier = 'local'): PlanCatalogItem {
  if (typeof rawId === 'string' && rawId in MEMBERSHIP_PLAN_CATALOG) {
    return MEMBERSHIP_PLAN_CATALOG[rawId as Exclude<MembershipPlanId, 'admin_verified'>];
  }
  return fallbackTier === 'member'
    ? MEMBERSHIP_PLAN_CATALOG.personal_monthly
    : MEMBERSHIP_PLAN_CATALOG.free_local;
}

interface AccountMembershipRecord {
  accountKey: string;
  tier: StoredTier;
  status: AccountStatus;
  source: 'default' | 'admin-grant' | 'code' | 'request-approved';
  planId?: MembershipPlanId;
  customerSegment?: CustomerSegment;
  billingCycle?: BillingCycle;
  pricePkr?: number;
  organizationName?: string;
  expiresAt?: string;
  grantedBy?: string;
  updatedAt: string;
}

interface MembershipRequestItem {
  id: string;
  ownerAccountKey: string;
  displayName: string;
  email?: string;
  planId?: MembershipPlanId;
  planLabel?: string;
  customerSegment?: CustomerSegment;
  billingCycle?: BillingCycle;
  pricePkr?: number;
  organizationName?: string;
  paymentReference?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
  resolvedBy?: string;
}

interface MembershipCodeItem {
  id: string;
  codeHash: string;
  label: string;
  planId?: MembershipPlanId;
  maxUses: number;
  usedCount: number;
  revoked: boolean;
  expiresAt: string;
  createdAt: string;
}

interface SiteGovernanceConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  localMobileOnlyMode: boolean;
  allowOperatorLogins: boolean;
  broadcastMessage: string;
  latestAppVersion?: string;
  apkDownloadUrl?: string;
  updateReleaseNotes?: string;
  updateAnnouncedAt?: string;
  updatedAt: string;
}

interface SecurityEventItem {
  id: string;
  type:
    | 'pair-pin-failed'
    | 'pair-lockout'
    | 'cross-account-blocked'
    | 'locked-command-blocked'
    | 'device-revoked'
    | 'account-suspended'
    | 'membership-changed';
  actorKey: string;
  detail: string;
  sourceIp: string;
  createdAt: string;
}

interface MembershipStoreData {
  memberships: Record<string, AccountMembershipRecord>;
  requests: MembershipRequestItem[];
  codes: MembershipCodeItem[];
  siteConfig: SiteGovernanceConfig;
  securityEvents: SecurityEventItem[];
}

type TeamRole = 'admin' | 'operator' | 'viewer';

interface StoredTeamMember {
  id: string;
  emailOrHandle: string;
  displayName: string;
  role: TeamRole;
  status: 'active' | 'pending';
  addedAt: string;
}

interface StoredTeamWorkspace {
  ownerAccountKey: string;
  ownerDisplayName: string;
  ownerEmail?: string;
  organizationName: string;
  members: StoredTeamMember[];
  updatedAt: string;
}

interface MindSkillRecord {
  id: string;
  conceptTitle: string;
  domain: string;
  conceptTags: string[];
  corePrinciple: string;
  explanation: string;
  howToSteps: string[];
  actionType: string;
  actionTarget?: string;
  source: string;
  updatedAt: string;
}

interface MindCandidateRecord {
  id: string;
  topic: string;
  insightText: string;
  concepts: string[];
  qualityReason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

interface MindStoreData {
  trainedSkills: MindSkillRecord[];
  disabledBuiltinIds: string[];
  candidates: MindCandidateRecord[];
}

interface StoredAccountSnapshot {
  accountKey: string;
  authMode: 'google' | 'operator';
  uid?: string;
  email?: string;
  displayName: string;
  providerId: string;
  platform: string;
  accountCreatedAt: string;
  firstSeenAt: string;
  lastLoginAt: string;
  lastActiveAt: string;
  workspace: Record<string, unknown>;
}

interface StoredCtrlMailMessage {
  id: string;
  fromAddress: string;
  fromName: string;
  toAddress: string;
  subject: string;
  body: string;
  ownerAccountKey: string;
  direction: 'inbound' | 'outbound';
  deliveryStatus: 'delivered-internal' | 'dispatched-ctrl-node';
  read: boolean;
  createdAt: string;
}

type BackgroundActionType = 'http-webhook' | 'create-task' | 'create-note' | 'ctrl-alert';

interface StoredScheduleRun {
  id: string;
  ok: boolean;
  detail: string;
  ranAt: string;
}

interface StoredBackgroundSchedule {
  id: string;
  ownerAccountKey: string;
  name: string;
  description: string;
  actionType: BackgroundActionType;
  target: string;
  intervalMinutes: number;
  enabled: boolean;
  createdAt: string;
  lastRunAt?: string;
  nextRunAt: string;
  runHistory: StoredScheduleRun[];
}

type WebhookActionType = 'ctrl-alert' | 'create-task' | 'create-note';

interface StoredWebhookEvent {
  id: string;
  sourceIp: string;
  summary: string;
  receivedAt: string;
}

interface StoredWebhookEndpoint {
  id: string;
  ownerAccountKey: string;
  name: string;
  actionType: WebhookActionType;
  secretHash: string;
  enabled: boolean;
  triggerCount: number;
  lastTriggeredAt?: string;
  recentEvents: StoredWebhookEvent[];
  createdAt: string;
}

const DEFAULT_SITE_CONFIG: SiteGovernanceConfig = {
  maintenanceMode: false,
  maintenanceMessage:
    'CTRL is currently in Admin maintenance mode. Local & Pro actions are temporarily paused.',
  localMobileOnlyMode: true,
  allowOperatorLogins: true,
  broadcastMessage: '',
  latestAppVersion: '2.4.0',
  apkDownloadUrl: '',
  updateReleaseNotes: '',
  updateAnnouncedAt: '',
  updatedAt: new Date(0).toISOString(),
};

const VALID_DEVICE_KINDS: DeviceKind[] = ['Mobile', 'Desktop', 'Laptop', 'Server'];
const VALID_CMD_TYPES: RemoteCommandType[] = [
  'alert',
  'vibrate',
  'open-url',
  'clipboard-push',
  'launch-app',
  'ring-siren',
  'screen-flash',
  'request-location',
];
const VALID_APP_CATS = new Set([
  'Social',
  'Media',
  'Communication',
  'Utility',
  'Browser',
  'Custom',
]);
const VALID_MIND_DOMAINS = new Set([
  'Core Platform',
  'Projects',
  'Accounts & Email',
  'Device Control',
  'Automation',
  'Security',
  'Monitoring & Data',
  'Developer APIs',
  'General Knowledge',
  'Community Learned',
]);
const VALID_MIND_ACTIONS = new Set([
  'none',
  'navigate',
  'create-task',
  'create-note',
  'create-project',
  'run-audit',
]);

function cleanString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function isSafeAppLaunchUri(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/^(javascript|vbscript|data|file|blob):/i.test(trimmed)) return false;
  return /^[a-z][a-z0-9+.-]*:(?:\/\/)?[^\s<>"{}|\\^`]+$/i.test(trimmed);
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeMobileApps(raw: unknown): MobileAppEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: MobileAppEntry[] = [];
  for (const item of raw.slice(0, 60)) {
    const a = (item || {}) as Record<string, unknown>;
    const name = typeof a.name === 'string' ? a.name.trim().slice(0, 60) : '';
    const uri = typeof a.packageOrUri === 'string' ? a.packageOrUri.trim().slice(0, 320) : '';
    if (!name || !uri || !isSafeAppLaunchUri(uri)) continue;
    const rawCat = typeof a.category === 'string' ? a.category.trim() : 'Custom';
    const category = VALID_APP_CATS.has(rawCat)
      ? (rawCat as MobileAppEntry['category'])
      : 'Custom';
    const rawSrc = typeof a.source === 'string' ? a.source : 'preset';
    const source = rawSrc === 'android-bridge' || rawSrc === 'user' ? rawSrc : 'preset';
    out.push({
      id: (typeof a.id === 'string' ? a.id.trim().slice(0, 64) : '') || randomUuid(),
      name,
      packageOrUri: uri,
      category,
      platform: typeof a.platform === 'string' ? a.platform.trim().slice(0, 40) : 'Mobile',
      source,
    });
  }
  return out;
}

function buildCtrlMailAddress(seed: string, fallbackKey: string): string {
  const base = (seed.includes('@') ? seed.split('@')[0] : seed)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
  const safeSlug =
    base.length >= 2
      ? base
      : fallbackKey.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 16) || 'operator';
  return `${safeSlug}@ctrl.local`;
}

function isSafeInformativeInsight(text: string): boolean {
  if (text.length < 20 || text.length > 550) return false;
  if (/<script|<\/|javascript:|onerror=|onload=/i.test(text)) return false;
  if (
    /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|-----BEGIN\s|bearer\s+[a-z0-9._-]{15,}|password\s*(is|:|=)\s*\S+)/i.test(
      text
    )
  ) {
    return false;
  }
  return true;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function validatePublicHttpsEndpoint(rawUrl: string):
  | { ok: true; url: URL }
  | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Invalid endpoint URL syntax.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Server probe only permits https:// public endpoints.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded credentials in URLs are not permitted.' };
  }
  const host = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return {
      ok: false,
      error: 'Local/private hostnames cannot be accessed from edge server.',
    };
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && isBlockedIpv4(host)) {
    return { ok: false, error: 'Private, loopback, or metadata IP addresses are blocked.' };
  }
  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('ff')
    ) {
      return { ok: false, error: 'Private or reserved IPv6 addresses are blocked.' };
    }
  }
  return { ok: true, url: parsed };
}

function toPublicDevice(d: EnrolledDevice, now = Date.now()) {
  return {
    id: d.id,
    ownerAccountKey: d.ownerAccountKey || 'admin',
    ownerEmail: d.ownerEmail,
    deviceName: d.deviceName,
    ownerName: d.ownerName,
    kind: d.kind,
    platform: d.platform,
    cpuCores: d.cpuCores,
    memoryInfo: d.memoryInfo,
    viewport: d.viewport,
    battery: d.battery,
    networkInfo: d.networkInfo || 'Standard',
    locked: Boolean(d.locked),
    strictConfirm: d.strictConfirm !== false,
    apps: Array.isArray(d.apps) ? d.apps : [],
    lastLocation: d.lastLocation,
    enrolledAt: d.enrolledAt,
    lastSeen: d.lastSeen,
    isOnline: now - Date.parse(d.lastSeen) < 25000,
    commands: d.commands.slice(0, 12),
  };
}

function toPublicHook(h: StoredWebhookEndpoint) {
  return {
    id: h.id,
    name: h.name,
    actionType: h.actionType,
    enabled: h.enabled,
    triggerCount: h.triggerCount,
    lastTriggeredAt: h.lastTriggeredAt,
    recentEvents: h.recentEvents.slice(0, 12),
    createdAt: h.createdAt,
  };
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = (request.headers.get('Origin') || '').replace(/\/+$/, '');
  const appOrigin = (env.APP_URL || '').trim().replace(/\/+$/, '');
  if (
    origin &&
    (origin === 'https://ctrl.uq277393.workers.dev' ||
      origin === 'https://localhost' ||
      origin === 'http://localhost' ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
      origin.startsWith('capacitor://') ||
      origin.startsWith('ionic://') ||
      origin.startsWith('app://') ||
      (appOrigin && origin === appOrigin) ||
      origin.endsWith('.workers.dev') ||
      origin.endsWith('.run.app'))
  ) {
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers':
        'Content-Type, Authorization, X-CTRL-Session, X-CTRL-Name, X-CTRL-Operator-Token',
    };
  }
  return {};
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

// --- DURABLE OBJECT PERSISTENT STATE ENGINE ---
export class CtrlStateDO {
  private state: CfDurableObjectState;
  private env: Env;
  private startedAt = Date.now();
  private operatorSecret = '';
  private store: StoreData = { invites: [], devices: [] };
  private membershipStore: MembershipStoreData = {
    memberships: {},
    requests: [],
    codes: [],
    siteConfig: { ...DEFAULT_SITE_CONFIG },
    securityEvents: [],
  };
  private mindStore: MindStoreData = {
    trainedSkills: [],
    disabledBuiltinIds: [],
    candidates: [],
  };
  private accountsStore: StoredAccountSnapshot[] = [];
  private mailStore: StoredCtrlMailMessage[] = [];
  private schedulesStore: StoredBackgroundSchedule[] = [];
  private hooksStore: StoredWebhookEndpoint[] = [];
  private teamsStore: StoredTeamWorkspace[] = [];
  private chatBridgeStore: {
    threads: Array<{
      id: string;
      ownerAccountKey: string;
      app: 'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'slack' | 'custom';
      appLabel: string;
      contactName: string;
      contactHandle: string;
      deviceId?: string;
      deviceName?: string;
      unreadCount: number;
      lastMessagePreview: string;
      lastMessageAt: string;
      messages: Array<{
        id: string;
        threadId: string;
        direction: 'inbound' | 'outbound';
        senderName: string;
        text: string;
        deliveryChannel: 'notification-sync' | 'device-relay' | 'direct-link' | 'whatsapp-cloud-api';
        status: 'received' | 'sent' | 'queued-on-device' | 'opened-link' | 'failed';
        deviceId?: string;
        deviceName?: string;
        errorDetail?: string;
        createdAt: string;
      }>;
    }>;
    tokens: Array<{
      ownerAccountKey: string;
      tokenHash: string;
      createdAt: string;
    }>;
    consents: Array<{
      ownerAccountKey: string;
      permissionAcceptedAt: string;
      agreementAcceptedAt: string;
    }>;
  } = { threads: [], tokens: [], consents: [] };

  private deviceSockets = new Map<string, Set<CfWebSocket>>();
  private workspaceSockets = new Map<string, Set<CfWebSocket>>();
  private adminFleetSockets = new Set<CfWebSocket>();

  constructor(state: CfDurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
    void this.state.blockConcurrencyWhile(async () => {
      this.state.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
      );
      const savedSecret = this.getKv<string>('operator_secret', '');
      this.operatorSecret =
        (env.CTRL_SESSION_SECRET || '').trim() || savedSecret || randomHex(32);
      if (!savedSecret && !(env.CTRL_SESSION_SECRET || '').trim()) {
        this.putKv('operator_secret', this.operatorSecret);
      }

      const rawStore = this.getKv<Partial<StoreData>>('store', {});
      this.store = {
        invites: Array.isArray(rawStore.invites) ? rawStore.invites : [],
        devices: Array.isArray(rawStore.devices) ? rawStore.devices : [],
        connectRequests: Array.isArray(rawStore.connectRequests)
          ? rawStore.connectRequests
          : [],
      };

      const rawM = this.getKv<Partial<MembershipStoreData>>('membership', {});
      this.membershipStore = {
        memberships:
          rawM.memberships && typeof rawM.memberships === 'object' ? rawM.memberships : {},
        requests: Array.isArray(rawM.requests) ? rawM.requests : [],
        codes: Array.isArray(rawM.codes) ? rawM.codes : [],
        siteConfig:
          rawM.siteConfig && typeof rawM.siteConfig === 'object'
            ? { ...DEFAULT_SITE_CONFIG, ...rawM.siteConfig }
            : { ...DEFAULT_SITE_CONFIG },
        securityEvents: Array.isArray(rawM.securityEvents) ? rawM.securityEvents : [],
      };

      const rawMind = this.getKv<Partial<MindStoreData>>('mind', {});
      this.mindStore = {
        trainedSkills: Array.isArray(rawMind.trainedSkills) ? rawMind.trainedSkills : [],
        disabledBuiltinIds: Array.isArray(rawMind.disabledBuiltinIds)
          ? rawMind.disabledBuiltinIds
          : [],
        candidates: Array.isArray(rawMind.candidates) ? rawMind.candidates : [],
      };

      this.accountsStore = this.getKv<StoredAccountSnapshot[]>('accounts', []);
      this.mailStore = this.getKv<StoredCtrlMailMessage[]>('mail', []);
      this.schedulesStore = this.getKv<StoredBackgroundSchedule[]>('schedules', []);
      this.hooksStore = this.getKv<StoredWebhookEndpoint[]>('hooks', []);
      this.teamsStore = this.getKv<StoredTeamWorkspace[]>('teams', []);
      const rawChat = this.getKv<{ threads?: unknown[]; tokens?: unknown[]; consents?: unknown[] }>('chat_bridge', {});
      this.chatBridgeStore = {
        threads: Array.isArray(rawChat.threads)
          ? (rawChat.threads as typeof this.chatBridgeStore.threads)
          : [],
        tokens: Array.isArray(rawChat.tokens)
          ? (rawChat.tokens as typeof this.chatBridgeStore.tokens)
          : [],
        consents: Array.isArray(rawChat.consents)
          ? (rawChat.consents as typeof this.chatBridgeStore.consents)
          : [],
      };
    });
  }

  private getKv<T>(key: string, fallback: T): T {
    try {
      const rows = this.state.storage.sql
        .exec('SELECT value FROM kv_store WHERE key = ?', key)
        .toArray();
      if (!rows.length || typeof rows[0]?.value !== 'string') return fallback;
      return JSON.parse(rows[0].value) as T;
    } catch {
      return fallback;
    }
  }

  private putKv(key: string, value: unknown): void {
    this.state.storage.sql.exec(
      'INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)',
      key,
      JSON.stringify(value)
    );
  }

  private saveStore(): void {
    this.putKv('store', this.store);
  }

  private saveMembershipStore(): void {
    this.putKv('membership', this.membershipStore);
  }

  private saveMindStore(): void {
    this.putKv('mind', this.mindStore);
  }

  private saveAccountsStore(): void {
    this.putKv('accounts', this.accountsStore);
  }

  private saveMailStore(): void {
    this.putKv('mail', this.mailStore);
  }

  private saveSchedulesStore(): void {
    this.putKv('schedules', this.schedulesStore);
    void this.scheduleNextAlarm();
  }

  private saveHooksStore(): void {
    this.putKv('hooks', this.hooksStore);
  }

  private saveTeamsStore(): void {
    this.putKv('teams', this.teamsStore);
  }

  private saveChatBridgeStore(): void {
    this.putKv('chat_bridge', this.chatBridgeStore);
  }

  private normalizeSyncedApp(raw: unknown): {
    app: 'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'slack' | 'custom';
    appLabel: string;
  } {
    const lower = cleanString(raw, 40, 'whatsapp').toLowerCase();
    if (lower.includes('whatsapp') || lower.includes('com.whatsapp')) {
      return { app: 'whatsapp', appLabel: 'WhatsApp' };
    }
    if (lower.includes('telegram') || lower.includes('org.telegram')) {
      return { app: 'telegram', appLabel: 'Telegram' };
    }
    if (lower === 'sms' || lower.includes('message') || lower.includes('mms')) {
      return { app: 'sms', appLabel: 'Messages (SMS)' };
    }
    if (lower.includes('insta')) {
      return { app: 'instagram', appLabel: 'Instagram' };
    }
    if (lower.includes('mail') || lower.includes('gmail')) {
      return { app: 'email', appLabel: 'Email' };
    }
    if (lower.includes('slack')) {
      return { app: 'slack', appLabel: 'Slack' };
    }
    return { app: 'custom', appLabel: cleanString(raw, 32, 'Mobile App') };
  }

  private buildAppDeepLink(
    app: 'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'slack' | 'custom',
    contactHandle: string,
    text: string
  ): string {
    const encodedText = encodeURIComponent(text.slice(0, 400));
    const digits = contactHandle.replace(/[^\d]/g, '').slice(0, 18);
    if (app === 'whatsapp') {
      return digits.length >= 7
        ? `https://wa.me/${digits}?text=${encodedText}`
        : `https://api.whatsapp.com/send?text=${encodedText}`;
    }
    if (app === 'sms') {
      return digits ? `sms:${digits}?body=${encodedText}` : `sms:?body=${encodedText}`;
    }
    if (app === 'telegram') {
      const cleanHandle = contactHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
      return cleanHandle ? `https://t.me/${cleanHandle}` : `tg://msg?text=${encodedText}`;
    }
    if (app === 'email') {
      return `mailto:${encodeURIComponent(contactHandle.trim().slice(0, 120))}?body=${encodedText}`;
    }
    if (app === 'instagram') {
      const cleanHandle = contactHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
      return cleanHandle
        ? `https://www.instagram.com/${cleanHandle}/`
        : 'https://www.instagram.com/direct/inbox/';
    }
    return `https://wa.me/${digits}?text=${encodedText}`;
  }

  private upsertSyncedChatMessage(params: {
    ownerAccountKey: string;
    app: 'whatsapp' | 'telegram' | 'sms' | 'instagram' | 'email' | 'slack' | 'custom';
    appLabel: string;
    contactName: string;
    contactHandle: string;
    text: string;
    direction: 'inbound' | 'outbound';
    senderName: string;
    deliveryChannel: 'notification-sync' | 'device-relay' | 'direct-link' | 'whatsapp-cloud-api';
    status: 'received' | 'sent' | 'queued-on-device' | 'opened-link' | 'failed';
    deviceId?: string;
    deviceName?: string;
    errorDetail?: string;
    incrementUnread?: boolean;
  }) {
    const nowIso = new Date().toISOString();
    const cleanHandle = params.contactHandle.trim().slice(0, 120);
    const cleanName = params.contactName.trim().slice(0, 80) || cleanHandle || params.appLabel;
    const handleDigits = cleanHandle.replace(/[^\d]/g, '').slice(0, 18);

    let thread = this.chatBridgeStore.threads.find((t) => {
      if (t.ownerAccountKey !== params.ownerAccountKey || t.app !== params.app) return false;
      if (handleDigits.length >= 7 && t.contactHandle.replace(/[^\d]/g, '').slice(0, 18) === handleDigits) {
        return true;
      }
      if (cleanHandle && t.contactHandle.toLowerCase() === cleanHandle.toLowerCase()) {
        return true;
      }
      return t.contactName.toLowerCase() === cleanName.toLowerCase();
    });

    if (!thread) {
      thread = {
        id: randomUuid(),
        ownerAccountKey: params.ownerAccountKey,
        app: params.app,
        appLabel: params.appLabel,
        contactName: cleanName,
        contactHandle: cleanHandle,
        deviceId: params.deviceId,
        deviceName: params.deviceName,
        unreadCount: 0,
        lastMessagePreview: '',
        lastMessageAt: nowIso,
        messages: [],
      };
      this.chatBridgeStore.threads.unshift(thread);
    } else {
      if (params.deviceId) thread.deviceId = params.deviceId;
      if (params.deviceName) thread.deviceName = params.deviceName;
      if (cleanName && thread.contactName === thread.contactHandle) {
        thread.contactName = cleanName;
      }
    }

    const message = {
      id: randomUuid(),
      threadId: thread.id,
      direction: params.direction,
      senderName: params.senderName.slice(0, 80),
      text: params.text.slice(0, 2000),
      deliveryChannel: params.deliveryChannel,
      status: params.status,
      deviceId: params.deviceId,
      deviceName: params.deviceName,
      errorDetail: params.errorDetail,
      createdAt: nowIso,
    };

    thread.messages = [...thread.messages, message].slice(-120);
    thread.lastMessagePreview = message.text.slice(0, 120);
    thread.lastMessageAt = nowIso;
    if (params.incrementUnread) {
      thread.unreadCount = Math.min(999, (thread.unreadCount || 0) + 1);
    }

    this.chatBridgeStore.threads.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    this.chatBridgeStore.threads = this.chatBridgeStore.threads.slice(0, 400);
    this.saveChatBridgeStore();

    this.pushToWorkspace(params.ownerAccountKey, {
      type: 'chat:message',
      threadId: thread.id,
      thread,
      message,
    });

    return { thread, message };
  }

  private async scheduleNextAlarm(): Promise<void> {
    const dueTimes = this.schedulesStore
      .filter((s) => s.enabled)
      .map((s) => Date.parse(s.nextRunAt))
      .filter((t) => Number.isFinite(t));
    if (dueTimes.length > 0) {
      const earliest = Math.max(Date.now() + 5000, Math.min(...dueTimes));
      await this.state.storage.setAlarm(earliest);
    }
  }

  private sendWsJson(ws: CfWebSocket, payload: unknown): void {
    if (ws.readyState === WS_OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore closed socket
      }
    }
  }

  private pushToDevice(deviceId: string, payload: unknown): boolean {
    const set = this.deviceSockets.get(deviceId);
    if (!set || set.size === 0) return false;
    let delivered = false;
    for (const ws of set) {
      if (ws.readyState === WS_OPEN) {
        this.sendWsJson(ws, payload);
        delivered = true;
      }
    }
    return delivered;
  }

  private pushToWorkspace(accountKey: string, payload: unknown): void {
    const set = this.workspaceSockets.get(accountKey);
    if (!set) return;
    for (const ws of set) {
      this.sendWsJson(ws, payload);
    }
  }

  private notifyAdminFleet(event: string): void {
    for (const ws of this.adminFleetSockets) {
      this.sendWsJson(ws, { type: 'fleet:update', event, at: new Date().toISOString() });
    }
  }

  private recordSecurityEvent(
    type: SecurityEventItem['type'],
    actorKey: string,
    detail: string,
    sourceIp = 'system'
  ): void {
    const entry: SecurityEventItem = {
      id: randomUuid(),
      type,
      actorKey: actorKey.slice(0, 120),
      detail: detail.slice(0, 260),
      sourceIp: sourceIp.slice(0, 64),
      createdAt: new Date().toISOString(),
    };
    this.membershipStore.securityEvents = [
      entry,
      ...this.membershipStore.securityEvents,
    ].slice(0, 120);
    this.saveMembershipStore();
  }

  private async signOperatorId(sessionId: string): Promise<string> {
    const sig = await hmacSignHex(this.operatorSecret, sessionId);
    return `${sessionId}.${sig}`;
  }

  private async verifyOperatorToken(raw: string): Promise<string | null> {
    const cleaned = raw.trim();
    const dotIdx = cleaned.indexOf('.');
    if (dotIdx <= 0) return null;
    const sessionId = cleaned.slice(0, dotIdx);
    const sig = cleaned.slice(dotIdx + 1);
    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(sig)) {
      return null;
    }
    const expected = await hmacSignHex(this.operatorSecret, sessionId);
    return safeEqualHex(sig, expected) ? sessionId : null;
  }

  private getEffectiveMembership(accountKey: string, isAdmin: boolean) {
    if (isAdmin) {
      return {
        tier: 'admin' as const,
        status: 'active' as AccountStatus,
        source: 'verified-admin',
        planId: 'admin_verified' as MembershipPlanId,
        planName: 'Verified Admin Full Control',
        customerSegment: 'company' as CustomerSegment,
        billingCycle: 'none' as BillingCycle,
        pricePkr: 0,
        maxDevices: 50,
        organizationName: undefined,
        expiresAt: undefined,
        siteConfig: this.membershipStore.siteConfig,
      };
    }
    const rec = this.membershipStore.memberships[accountKey];
    if (!rec) {
      const free = MEMBERSHIP_PLAN_CATALOG.free_local;
      return {
        tier: 'local' as const,
        status: 'active' as AccountStatus,
        source: 'default',
        planId: free.id,
        planName: free.label,
        customerSegment: free.customerSegment,
        billingCycle: free.billingCycle,
        pricePkr: free.pricePkr,
        maxDevices: free.maxDevices,
        organizationName: undefined,
        expiresAt: undefined,
        siteConfig: this.membershipStore.siteConfig,
      };
    }
    const expired =
      rec.tier === 'member' &&
      Boolean(rec.expiresAt) &&
      Date.now() > Date.parse(rec.expiresAt || '');
    const effectiveTier: StoredTier = rec.tier === 'member' && !expired ? 'member' : 'local';
    const planMeta = resolvePlanCatalog(
      effectiveTier === 'member' ? rec.planId : 'free_local',
      effectiveTier
    );
    return {
      tier: effectiveTier,
      status: (rec.status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
      source: expired ? 'expired' : rec.source || 'admin-grant',
      planId: planMeta.id,
      planName: planMeta.label,
      customerSegment: rec.customerSegment || planMeta.customerSegment,
      billingCycle: rec.billingCycle || planMeta.billingCycle,
      pricePkr: typeof rec.pricePkr === 'number' ? rec.pricePkr : planMeta.pricePkr,
      maxDevices: planMeta.maxDevices,
      organizationName: rec.organizationName,
      expiresAt: rec.expiresAt,
      siteConfig: this.membershipStore.siteConfig,
    };
  }

  private getBearer(request: Request): string {
    const auth = request.headers.get('Authorization') || '';
    return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  }

  private async resolveCallerIdentity(
    request: Request,
    body?: Record<string, unknown>,
    url?: URL
  ): Promise<
    | {
        ok: true;
        strongAuth: boolean;
        isAdmin: boolean;
        accountKey: string;
        displayName: string;
        email?: string;
        ctrlAddress: string;
      }
    | { ok: false }
  > {
    const token = this.getBearer(request);
    const verified = await verifyFirebaseIdToken(token);
    const headerName = cleanString(request.headers.get('X-CTRL-Name'), 80);

    if (verified.ok && verified.uid) {
      const displayName = headerName || verified.email?.split('@')[0] || 'Operator';
      const ctrlAddress = buildCtrlMailAddress(
        verified.email || displayName,
        verified.uid
      );
      const isAdmin =
        verified.emailVerified === true &&
        (verified.email || '').trim().toLowerCase() === ADMIN_EMAIL;
      return {
        ok: true,
        strongAuth: true,
        isAdmin,
        accountKey: `fb_${verified.uid}`,
        displayName,
        email: verified.email,
        ctrlAddress,
      };
    }

    const opHeader = cleanString(
      request.headers.get('X-CTRL-Operator-Token') ||
        (token && token.includes('.') ? token : ''),
      200
    );
    const verifiedOpId = opHeader ? await this.verifyOperatorToken(opHeader) : null;
    if (verifiedOpId) {
      const displayName = headerName || 'Operator';
      return {
        ok: true,
        strongAuth: true,
        isAdmin: false,
        accountKey: `op_${verifiedOpId}`,
        displayName,
        ctrlAddress: buildCtrlMailAddress(displayName, verifiedOpId),
      };
    }

    const rawSessionKey = cleanString(
      request.headers.get('X-CTRL-Session') ||
        body?.sessionKey ||
        url?.searchParams.get('sessionKey') ||
        '',
      80
    ).replace(/[^a-zA-Z0-9_-]/g, '');

    if (rawSessionKey.length >= 6) {
      const displayName = headerName || 'Operator';
      return {
        ok: true,
        strongAuth: false,
        isAdmin: false,
        accountKey: `op_${rawSessionKey}`,
        displayName,
        ctrlAddress: buildCtrlMailAddress(displayName, rawSessionKey),
      };
    }

    return { ok: false };
  }

  private async verifyAdminRequest(
    request: Request
  ): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const token = this.getBearer(request);
    if (!token) return { ok: false, status: 401, error: 'Admin sign-in required.' };
    const verified = await verifyFirebaseIdToken(token);
    if (!verified.ok) return { ok: false, status: 401, error: 'Admin sign-in required.' };
    if (
      !verified.emailVerified ||
      (verified.email || '').trim().toLowerCase() !== ADMIN_EMAIL
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Restricted to authorized CTRL Admin account.',
      };
    }
    return { ok: true };
  }

  private async executeBackgroundSchedule(
    sched: StoredBackgroundSchedule
  ): Promise<StoredScheduleRun> {
    const ranAt = new Date().toISOString();
    if (sched.actionType === 'http-webhook') {
      const check = validatePublicHttpsEndpoint(sched.target);
      if (!check.ok) {
        return { id: randomUuid(), ok: false, detail: check.error, ranAt };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const start = Date.now();
      try {
        const resp = await fetch(check.url.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'CTRL-Edge-Scheduler/2.0' },
        });
        const latencyMs = Date.now() - start;
        return {
          id: randomUuid(),
          ok: resp.ok,
          detail: `HTTPS ${resp.status} (${latencyMs}ms)`,
          ranAt,
        };
      } catch {
        return {
          id: randomUuid(),
          ok: false,
          detail: 'Endpoint unreachable or timed out.',
          ranAt,
        };
      } finally {
        clearTimeout(timer);
      }
    }
    return {
      id: randomUuid(),
      ok: true,
      detail: `Executed ${sched.actionType}: "${sched.target.slice(0, 90)}"`,
      ranAt,
    };
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    let changed = false;
    for (const sched of this.schedulesStore) {
      if (!sched.enabled) continue;
      const dueMs = Date.parse(sched.nextRunAt);
      if (Number.isNaN(dueMs) || dueMs > now) continue;
      const entry = await this.executeBackgroundSchedule(sched);
      sched.lastRunAt = entry.ranAt;
      sched.nextRunAt = new Date(
        now + Math.max(1, sched.intervalMinutes) * 60000
      ).toISOString();
      sched.runHistory = [entry, ...sched.runHistory].slice(0, 15);
      changed = true;
      this.pushToWorkspace(sched.ownerAccountKey, {
        type: 'scheduler:run',
        scheduleId: sched.id,
        name: sched.name,
        actionType: sched.actionType,
        target: sched.target,
        entry,
      });
    }
    if (changed) {
      this.saveSchedulesStore();
    } else {
      await this.scheduleNextAlarm();
    }
  }

  private handleWebSocketUpgrade(): Response {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    let boundDeviceId: string | null = null;
    let boundAccountKey: string | null = null;
    let isAdminSocket = false;
    let callerIsMember = false;

    const cleanupSocket = () => {
      if (boundDeviceId) {
        this.deviceSockets.get(boundDeviceId)?.delete(server);
      }
      if (boundAccountKey) {
        this.workspaceSockets.get(boundAccountKey)?.delete(server);
      }
      if (isAdminSocket) {
        this.adminFleetSockets.delete(server);
      }
    };

    server.addEventListener('close', cleanupSocket);
    server.addEventListener('error', cleanupSocket);

    server.addEventListener('message', (event) => {
      void (async () => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data || '{}')) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = typeof msg.type === 'string' ? msg.type : '';
        if (type === 'ping') {
          this.sendWsJson(server, { type: 'pong' });
          return;
        }

        if (type === 'device-auth') {
          const rawToken = cleanString(msg.deviceToken, 128);
          if (!rawToken) {
            this.sendWsJson(server, { type: 'ws:error', error: 'Missing device token.' });
            return;
          }
          const hash = await sha256Hex(rawToken);
          const device = this.store.devices.find((d) => d.deviceTokenHash === hash);
          if (!device) {
            this.sendWsJson(server, { type: 'device-revoked' });
            server.close(4001, 'Unknown device');
            return;
          }
          boundDeviceId = device.id;
          let set = this.deviceSockets.get(device.id);
          if (!set) {
            set = new Set();
            this.deviceSockets.set(device.id, set);
          }
          set.add(server);
          device.lastSeen = new Date().toISOString();
          const pending = device.locked
            ? []
            : device.commands.filter((c) => c.status === 'queued');
          for (const c of pending) c.status = 'delivered';
          this.saveStore();
          this.sendWsJson(server, {
            type: 'device-ready',
            deviceId: device.id,
            locked: Boolean(device.locked),
          });
          if (pending.length > 0) {
            this.sendWsJson(server, { type: 'commands', commands: pending });
          }
          return;
        }

        if (type === 'workspace-auth') {
          const token = cleanString(msg.token, 4096);
          const opToken = cleanString(msg.operatorToken, 200);
          const verified = await verifyFirebaseIdToken(token);
          let accountKey = '';
          let isAdmin = false;
          if (verified.ok && verified.uid) {
            accountKey = `fb_${verified.uid}`;
            isAdmin =
              verified.emailVerified === true &&
              (verified.email || '').trim().toLowerCase() === ADMIN_EMAIL;
          } else if (opToken) {
            const opId = await this.verifyOperatorToken(opToken);
            if (opId) accountKey = `op_${opId}`;
          }
          if (!accountKey) {
            const rawSession = cleanString(msg.sessionKey, 80).replace(
              /[^a-zA-Z0-9_-]/g,
              ''
            );
            if (rawSession.length >= 6) accountKey = `op_${rawSession}`;
          }
          if (!accountKey) {
            this.sendWsJson(server, {
              type: 'ws:error',
              error: 'Session authentication failed.',
            });
            return;
          }
          boundAccountKey = accountKey;
          isAdminSocket = isAdmin;
          const eff = this.getEffectiveMembership(accountKey, isAdmin);
          callerIsMember = isAdmin || eff.tier === 'member' || !eff.siteConfig.localMobileOnlyMode;

          let set = this.workspaceSockets.get(accountKey);
          if (!set) {
            set = new Set();
            this.workspaceSockets.set(accountKey, set);
          }
          set.add(server);
          if (isAdmin) {
            this.adminFleetSockets.add(server);
          }
          this.sendWsJson(server, {
            type: 'ws:ready',
            accountKey,
            isAdmin,
            edgeMode: true,
          });
          return;
        }

        if (type === 'ssh:connect') {
          this.sendWsJson(server, {
            type: 'ssh:error',
            error: !callerIsMember
              ? 'Pro Membership required to use SSH Gateway.'
              : 'Direct TCP SSH2 tunneling requires the Node server (server.ts) or BACKEND_URL configured on Cloudflare Workers.',
          });
          return;
        }

        if (type === 'mqtt:connect') {
          this.sendWsJson(server, {
            type: 'mqtt:error',
            error: !callerIsMember
              ? 'Pro Membership required to use MQTT IoT Bridge.'
              : 'Direct TCP MQTT broker bridging requires the Node server (server.ts) or BACKEND_URL configured on Cloudflare Workers.',
          });
          return;
        }
      })();
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    } as unknown as ResponseInit);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const cors = corsHeaders(request, this.env);

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (path === '/ws' && (request.headers.get('Upgrade') || '').toLowerCase() === 'websocket') {
      return this.handleWebSocketUpgrade();
    }

    const clientIp = cleanString(
      request.headers.get('CF-Connecting-IP') ||
        request.headers.get('X-Forwarded-For') ||
        'edge',
      64
    );

    let body: Record<string, unknown> = {};
    if (method !== 'GET' && method !== 'HEAD') {
      const contentType = request.headers.get('Content-Type') || '';
      const txt = await request.text().catch(() => '');
      if (contentType.includes('application/json')) {
        if (txt.trim()) {
          try {
            const parsed = JSON.parse(txt) as unknown;
            if (parsed && typeof parsed === 'object') {
              body = parsed as Record<string, unknown>;
            }
          } catch {
            return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400, cors);
          }
        }
      } else if (txt) {
        body = { message: txt };
      }
    }

    const json = (data: unknown, status = 200) => jsonResponse(data, status, cors);

    const requireMember = async () => {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok) {
        return { res: json({ ok: false, error: 'Session identity required.' }, 401), caller: null };
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') {
        return { res: json({ ok: false, error: 'Account is suspended by Admin.' }, 403), caller: null };
      }
      if (eff.siteConfig.maintenanceMode && !caller.isAdmin && method !== 'GET') {
        return { res: json({ ok: false, error: eff.siteConfig.maintenanceMessage }, 503), caller: null };
      }
      if (eff.siteConfig.localMobileOnlyMode && eff.tier === 'local') {
        return {
          res: json({ ok: false, error: 'Pro Membership required to use this module.' }, 403),
          caller: null,
        };
      }
      return { res: null, caller };
    };

    // --- HEALTH & CAPABILITIES ---
    if (method === 'GET' && path === '/api/health') {
      return json({
        ok: true,
        runtime: 'cloudflare-workers',
        uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && path === '/api/system/capabilities') {
      const now = Date.now();
      const activeInvites = this.store.invites.filter(
        (inv) =>
          !inv.revoked &&
          Date.parse(inv.expiresAt) > now &&
          (!inv.singleUse || inv.usedCount === 0)
      ).length;
      const onlineDevices = this.store.devices.filter(
        (d) => now - Date.parse(d.lastSeen) < 25000
      ).length;
      return json({
        ok: true,
        nodeVersion: 'Cloudflare Workers Edge',
        platform: 'cloudflare-workers',
        arch: 'v8-isolate',
        uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
        totalMemMB: 128,
        freeMemMB: 96,
        activeInvites,
        enrolledDevices: this.store.devices.length,
        onlineDevices,
      });
    }

    // --- OPERATOR SESSION ---
    if (method === 'POST' && path === '/api/session/operator') {
      if (!this.membershipStore.siteConfig.allowOperatorLogins) {
        return json(
          {
            ok: false,
            error:
              'New guest operator logins are currently paused by the Admin. Please sign in with Google.',
          },
          403
        );
      }
      const existingToken = cleanString(request.headers.get('X-CTRL-Operator-Token'), 200);
      const verifiedExisting = existingToken
        ? await this.verifyOperatorToken(existingToken)
        : null;
      if (verifiedExisting) {
        return json({ ok: true, sessionId: verifiedExisting, operatorToken: existingToken });
      }
      const sessionId = randomUuid().replace(/-/g, '').slice(0, 20);
      const operatorToken = await this.signOperatorId(sessionId);
      return json({ ok: true, sessionId, operatorToken });
    }

    // --- ADMIN STATUS & OVERVIEW ---
    if (method === 'GET' && path === '/api/admin/status') {
      const admin = await this.verifyAdminRequest(request);
      return json({ ok: true, isAdmin: admin.ok });
    }

    if (path.startsWith('/api/admin/')) {
      const admin = await this.verifyAdminRequest(request);
      if (!admin.ok) {
        return json({ ok: false, error: admin.error }, admin.status);
      }

      if (method === 'GET' && path === '/api/admin/overview') {
        const now = Date.now();
        const codes = this.membershipStore.codes.map((c) => ({
          id: c.id,
          label: c.label,
          planId: c.planId || 'personal_monthly',
          maxUses: c.maxUses,
          usedCount: c.usedCount,
          revoked: c.revoked,
          expiresAt: c.expiresAt,
          expired: now >= Date.parse(c.expiresAt),
          createdAt: c.createdAt,
        }));
        const requests = [...this.membershipStore.requests].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        return json({
          ok: true,
          siteConfig: this.membershipStore.siteConfig,
          memberships: this.membershipStore.memberships,
          requests,
          codes,
          securityEvents: this.membershipStore.securityEvents.slice(0, 60),
          allDevices: this.store.devices.map((d) => toPublicDevice(d, now)),
          accountSummaries: this.accountsStore.map((a) => ({
            accountKey: a.accountKey,
            uid: a.uid,
            displayName: a.displayName,
            email: a.email,
            authMode: a.authMode,
          })),
          stats: {
            totalAccounts: this.accountsStore.length,
            proMembers: Object.values(this.membershipStore.memberships).filter(
              (m) => m.tier === 'member' && m.status !== 'suspended'
            ).length,
            suspendedAccounts: Object.values(this.membershipStore.memberships).filter(
              (m) => m.status === 'suspended'
            ).length,
            pendingRequests: requests.filter((r) => r.status === 'pending').length,
            totalDevices: this.store.devices.length,
            onlineDevices: this.store.devices.filter(
              (d) => now - Date.parse(d.lastSeen) < 25000
            ).length,
          },
        });
      }

      if (method === 'POST' && path === '/api/admin/site-config') {
        const prevBroadcast = this.membershipStore.siteConfig.broadcastMessage;
        const prevAnnouncedAt = this.membershipStore.siteConfig.updateAnnouncedAt || '';
        const rawApkUrl =
          typeof body.apkDownloadUrl === 'string'
            ? body.apkDownloadUrl.trim().slice(0, 500)
            : this.membershipStore.siteConfig.apkDownloadUrl || '';
        const safeApkUrl =
          !rawApkUrl || isValidHttpUrl(rawApkUrl) || rawApkUrl.startsWith('/')
            ? rawApkUrl
            : this.membershipStore.siteConfig.apkDownloadUrl || '';
        const nextConfig: SiteGovernanceConfig = {
          maintenanceMode:
            typeof body.maintenanceMode === 'boolean'
              ? body.maintenanceMode
              : this.membershipStore.siteConfig.maintenanceMode,
          maintenanceMessage: cleanString(
            body.maintenanceMessage,
            240,
            this.membershipStore.siteConfig.maintenanceMessage
          ),
          localMobileOnlyMode:
            typeof body.localMobileOnlyMode === 'boolean'
              ? body.localMobileOnlyMode
              : this.membershipStore.siteConfig.localMobileOnlyMode,
          allowOperatorLogins:
            typeof body.allowOperatorLogins === 'boolean'
              ? body.allowOperatorLogins
              : this.membershipStore.siteConfig.allowOperatorLogins,
          broadcastMessage:
            typeof body.broadcastMessage === 'string'
              ? body.broadcastMessage.trim().slice(0, 260)
              : this.membershipStore.siteConfig.broadcastMessage,
          latestAppVersion:
            typeof body.latestAppVersion === 'string'
              ? body.latestAppVersion.trim().slice(0, 40)
              : this.membershipStore.siteConfig.latestAppVersion || '2.4.0',
          apkDownloadUrl: safeApkUrl,
          updateReleaseNotes:
            typeof body.updateReleaseNotes === 'string'
              ? body.updateReleaseNotes.trim().slice(0, 320)
              : this.membershipStore.siteConfig.updateReleaseNotes || '',
          updateAnnouncedAt:
            typeof body.updateAnnouncedAt === 'string'
              ? body.updateAnnouncedAt.trim().slice(0, 64)
              : prevAnnouncedAt,
          updatedAt: new Date().toISOString(),
        };
        this.membershipStore.siteConfig = nextConfig;
        this.saveMembershipStore();

        if (nextConfig.broadcastMessage && nextConfig.broadcastMessage !== prevBroadcast) {
          for (const [, set] of this.workspaceSockets) {
            for (const ws of set) {
              this.sendWsJson(ws, {
                type: 'site:broadcast',
                message: nextConfig.broadcastMessage,
                at: nextConfig.updatedAt,
              });
            }
          }
        }
        if (
          nextConfig.updateAnnouncedAt &&
          nextConfig.updateAnnouncedAt !== prevAnnouncedAt
        ) {
          for (const [, set] of this.workspaceSockets) {
            for (const ws of set) {
              this.sendWsJson(ws, {
                type: 'app:update-available',
                latestAppVersion: nextConfig.latestAppVersion,
                apkDownloadUrl: nextConfig.apkDownloadUrl,
                updateReleaseNotes: nextConfig.updateReleaseNotes,
                updateAnnouncedAt: nextConfig.updateAnnouncedAt,
              });
            }
          }
        }
        return json({ ok: true, siteConfig: nextConfig });
      }

      const accMemMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)\/membership$/);
      if (method === 'POST' && accMemMatch) {
        const rawTarget = decodeURIComponent(accMemMatch[1]).trim().slice(0, 160);
        if (!rawTarget) return json({ ok: false, error: 'Missing accountKey or email.' }, 400);
        let accountKey = rawTarget;
        if (rawTarget.includes('@')) {
          const found = this.accountsStore.find(
            (a) => (a.email || '').trim().toLowerCase() === rawTarget.toLowerCase()
          );
          if (!found) {
            return json(
              {
                ok: false,
                error: `No signed-in user found with email ${rawTarget}. They need to sign in at least once first.`,
              },
              404
            );
          }
          accountKey = found.accountKey;
        }
        const existing = this.membershipStore.memberships[accountKey];
        const requestedTier: StoredTier =
          body.tier === 'member'
            ? 'member'
            : body.tier === 'local'
              ? 'local'
              : existing?.tier || 'local';
        const requestedPlan = resolvePlanCatalog(
          body.planId || (requestedTier === 'local' ? 'free_local' : existing?.planId),
          requestedTier
        );
        const tier: StoredTier = body.tier === 'local' ? 'local' : requestedPlan.tier;
        const status: AccountStatus =
          body.status === 'suspended'
            ? 'suspended'
            : body.status === 'active'
              ? 'active'
              : existing?.status || 'active';
        const organizationName = cleanString(
          body.organizationName,
          100,
          existing?.organizationName || ''
        );
        const durationDaysRaw = Number(body.durationDays);
        let expiresAt: string | undefined;
        if (tier === 'member') {
          if (Number.isFinite(durationDaysRaw) && durationDaysRaw > 0) {
            expiresAt = new Date(Date.now() + durationDaysRaw * 86400 * 1000).toISOString();
          } else if (body.unlimited !== true && requestedPlan.durationDays > 0) {
            expiresAt = new Date(
              Date.now() + requestedPlan.durationDays * 86400 * 1000
            ).toISOString();
          }
        }
        const updated: AccountMembershipRecord = {
          accountKey,
          tier,
          status,
          source: 'admin-grant',
          planId: tier === 'member' ? requestedPlan.id : 'free_local',
          customerSegment: requestedPlan.customerSegment,
          billingCycle: tier === 'member' ? requestedPlan.billingCycle : 'none',
          pricePkr: tier === 'member' ? requestedPlan.pricePkr : 0,
          ...(organizationName ? { organizationName } : {}),
          ...(expiresAt ? { expiresAt } : {}),
          grantedBy: ADMIN_EMAIL,
          updatedAt: new Date().toISOString(),
        };
        this.membershipStore.memberships[accountKey] = updated;
        this.saveMembershipStore();
        this.recordSecurityEvent(
          status === 'suspended' ? 'account-suspended' : 'membership-changed',
          accountKey,
          `Admin set ${accountKey}: ${updated.planId} (tier=${tier}, status=${status})`
        );
        this.pushToWorkspace(accountKey, {
          type: 'membership:updated',
          tier,
          planId: updated.planId,
          status,
        });
        return json({ ok: true, membership: updated });
      }

      const reqResolveMatch = path.match(
        /^\/api\/admin\/membership-requests\/([^/]+)\/resolve$/
      );
      if (method === 'POST' && reqResolveMatch) {
        const id = decodeURIComponent(reqResolveMatch[1]).slice(0, 80);
        const decision = body.decision === 'approved' ? 'approved' : 'rejected';
        const target = this.membershipStore.requests.find((r) => r.id === id);
        if (!target) return json({ ok: false, error: 'Request not found.' }, 404);
        const now = new Date().toISOString();
        target.status = decision;
        target.updatedAt = now;
        target.resolvedBy = ADMIN_EMAIL;
        const chosenPlan = resolvePlanCatalog(target.planId, 'member');
        if (decision === 'approved') {
          const expiresAt =
            chosenPlan.durationDays > 0
              ? new Date(Date.now() + chosenPlan.durationDays * 86400 * 1000).toISOString()
              : undefined;
          this.membershipStore.memberships[target.ownerAccountKey] = {
            accountKey: target.ownerAccountKey,
            tier: 'member',
            status: 'active',
            source: 'request-approved',
            planId: chosenPlan.id,
            customerSegment: chosenPlan.customerSegment,
            billingCycle: chosenPlan.billingCycle,
            pricePkr: chosenPlan.pricePkr,
            ...(target.organizationName ? { organizationName: target.organizationName } : {}),
            ...(expiresAt ? { expiresAt } : {}),
            grantedBy: ADMIN_EMAIL,
            updatedAt: now,
          };
          this.recordSecurityEvent(
            'membership-changed',
            target.ownerAccountKey,
            `Approved ${chosenPlan.label} (PKR ${chosenPlan.pricePkr}) for ${target.displayName}`
          );
        }
        this.saveMembershipStore();
        this.pushToWorkspace(target.ownerAccountKey, {
          type: 'membership:updated',
          tier: decision === 'approved' ? 'member' : 'local',
          planId: decision === 'approved' ? chosenPlan.id : 'free_local',
          status: 'active',
          decision,
        });
        return json({ ok: true, request: target });
      }

      if (method === 'POST' && path === '/api/admin/membership-codes') {
        const label = cleanString(body.label, 80, 'CTRL Pro Pass');
        const chosenPlan = resolvePlanCatalog(body.planId, 'member');
        const maxUsesRaw = Number(body.maxUses);
        const maxUses =
          Number.isFinite(maxUsesRaw) && maxUsesRaw >= 1 && maxUsesRaw <= 500
            ? Math.round(maxUsesRaw)
            : 1;
        const hoursRaw = Number(body.expiresInHours);
        const hours =
          Number.isFinite(hoursRaw) && hoursRaw >= 1 && hoursRaw <= 8760 ? hoursRaw : 168;
        const rawCode = `CTRL-PRO-${randomHex(3).toUpperCase()}-${randomHex(3).toUpperCase()}`;
        const item: MembershipCodeItem = {
          id: randomUuid(),
          codeHash: await sha256Hex(rawCode),
          label,
          planId: chosenPlan.tier === 'member' ? chosenPlan.id : 'personal_monthly',
          maxUses,
          usedCount: 0,
          revoked: false,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
        };
        this.membershipStore.codes = [item, ...this.membershipStore.codes].slice(0, 60);
        this.saveMembershipStore();
        return json({
          ok: true,
          code: rawCode,
          summary: {
            id: item.id,
            label: item.label,
            planId: item.planId,
            maxUses: item.maxUses,
            usedCount: item.usedCount,
            revoked: item.revoked,
            expiresAt: item.expiresAt,
            expired: false,
            createdAt: item.createdAt,
          },
        });
      }

      const delCodeMatch = path.match(/^\/api\/admin\/membership-codes\/([^/]+)$/);
      if (method === 'DELETE' && delCodeMatch) {
        const id = decodeURIComponent(delCodeMatch[1]).slice(0, 80);
        this.membershipStore.codes = this.membershipStore.codes.filter((c) => c.id !== id);
        this.saveMembershipStore();
        return json({ ok: true });
      }

      if (method === 'GET' && path === '/api/admin/accounts') {
        const accounts = [...this.accountsStore].sort(
          (a, b) => Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt)
        );
        return json({ ok: true, accounts });
      }

      const delAccMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)$/);
      if (method === 'DELETE' && delAccMatch) {
        const key = decodeURIComponent(delAccMatch[1]).slice(0, 140);
        this.accountsStore = this.accountsStore.filter((r) => r.accountKey !== key);
        this.saveAccountsStore();
        return json({ ok: true });
      }

      if (method === 'GET' && path === '/api/admin/invites') {
        const invites = this.store.invites.map((inv) => ({
          id: inv.id,
          label: inv.label,
          singleUse: inv.singleUse,
          usedCount: inv.usedCount,
          revoked: inv.revoked,
          createdAt: inv.createdAt,
          expiresAt: inv.expiresAt,
          expired: Date.now() >= Date.parse(inv.expiresAt),
        }));
        return json({ ok: true, invites });
      }

      if (method === 'POST' && path === '/api/admin/invites') {
        const token = this.getBearer(request);
        const verified = await verifyFirebaseIdToken(token);
        const label = cleanString(body.label, 80, 'Authorized Device Invite');
        const singleUse = Boolean(body.singleUse);
        const rawMins = Number(body.expiresInMinutes);
        const minutes = Number.isFinite(rawMins) && rawMins >= 5 && rawMins <= 10080 ? rawMins : 60;
        const rawToken = randomHex(24);
        const pairingPin = randomPin6();
        const pinSalt = randomHex(12);
        const invite: InviteRecord = {
          id: randomUuid(),
          tokenHash: await sha256Hex(rawToken),
          ownerAccountKey: verified.uid ? `fb_${verified.uid}` : 'admin',
          ownerName: 'CTRL Admin',
          ownerEmail: ADMIN_EMAIL,
          pinSalt,
          pinHash: await sha256Hex(`${pairingPin}:${pinSalt}`),
          failedAttempts: 0,
          scope: 'admin',
          label,
          singleUse,
          usedCount: 0,
          revoked: false,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + minutes * 60 * 1000).toISOString(),
        };
        this.store.invites = [invite, ...this.store.invites].slice(0, 80);
        this.saveStore();
        return json({
          ok: true,
          token: rawToken,
          pairingPin,
          enrollPath: `/?pair=${rawToken}`,
          invite: {
            id: invite.id,
            label: invite.label,
            singleUse: invite.singleUse,
            usedCount: invite.usedCount,
            revoked: invite.revoked,
            createdAt: invite.createdAt,
            expiresAt: invite.expiresAt,
            expired: false,
          },
        });
      }

      const delInvMatch = path.match(/^\/api\/admin\/invites\/([^/]+)$/);
      if (method === 'DELETE' && delInvMatch) {
        const id = decodeURIComponent(delInvMatch[1]).slice(0, 64);
        this.store.invites = this.store.invites.filter((i) => i.id !== id);
        this.saveStore();
        return json({ ok: true });
      }

      if (method === 'GET' && path === '/api/admin/devices') {
        const now = Date.now();
        return json({
          ok: true,
          devices: this.store.devices.map((d) => toPublicDevice(d, now)),
        });
      }

      const adminDevLockMatch = path.match(/^\/api\/admin\/devices\/([^/]+)\/lock$/);
      if (method === 'POST' && adminDevLockMatch) {
        const id = decodeURIComponent(adminDevLockMatch[1]).slice(0, 80);
        const device = this.store.devices.find((d) => d.id === id);
        if (!device) return json({ ok: false, error: 'Device not found.' }, 404);
        device.locked = typeof body.locked === 'boolean' ? body.locked : !device.locked;
        this.saveStore();
        this.pushToDevice(device.id, { type: 'device-lock-changed', locked: device.locked });
        this.notifyAdminFleet('device-lock-toggled');
        return json({ ok: true, locked: device.locked });
      }

      const adminDevCmdMatch = path.match(/^\/api\/admin\/devices\/([^/]+)\/command$/);
      if (method === 'POST' && adminDevCmdMatch) {
        const id = decodeURIComponent(adminDevCmdMatch[1]).slice(0, 64);
        const type = cleanString(body.type, 32) as RemoteCommandType;
        const title = cleanString(body.title, 80, 'CTRL Command');
        const payload = cleanString(body.payload, 500);
        if (!VALID_CMD_TYPES.includes(type)) {
          return json({ ok: false, error: 'Invalid command type.' }, 400);
        }
        if (type === 'open-url' && !isValidHttpUrl(payload)) {
          return json({ ok: false, error: 'URL commands must use http:// or https://.' }, 400);
        }
        if (type === 'launch-app' && !isSafeAppLaunchUri(payload)) {
          return json({ ok: false, error: 'App URI scheme is missing or disallowed.' }, 400);
        }
        if (
          type !== 'vibrate' &&
          type !== 'ring-siren' &&
          type !== 'screen-flash' &&
          type !== 'request-location' &&
          !payload
        ) {
          return json({ ok: false, error: 'Command payload is required.' }, 400);
        }
        const device = this.store.devices.find((d) => d.id === id);
        if (!device) return json({ ok: false, error: 'Device not found.' }, 404);
        const cmd: RemoteCommand = {
          id: randomUuid(),
          type,
          title,
          payload: payload || type,
          status: 'queued',
          createdAt: new Date().toISOString(),
        };
        if (this.pushToDevice(device.id, { type: 'commands', commands: [cmd] })) {
          cmd.status = 'delivered';
        }
        device.commands = [cmd, ...device.commands].slice(0, 20);
        this.saveStore();
        this.notifyAdminFleet('command-dispatched');
        return json({ ok: true, command: cmd });
      }

      const adminDelDevMatch = path.match(/^\/api\/admin\/devices\/([^/]+)$/);
      if (method === 'DELETE' && adminDelDevMatch) {
        const id = decodeURIComponent(adminDelDevMatch[1]).slice(0, 64);
        this.store.devices = this.store.devices.filter((d) => d.id !== id);
        this.saveStore();
        const activeSet = this.deviceSockets.get(id);
        if (activeSet) {
          for (const ws of activeSet) {
            this.sendWsJson(ws, { type: 'device-revoked' });
            ws.close();
          }
          this.deviceSockets.delete(id);
        }
        this.notifyAdminFleet('device-removed');
        return json({ ok: true });
      }

      if (method === 'GET' && path === '/api/admin/mind/state') {
        return json({ ok: true, ...this.mindStore });
      }

      if (method === 'POST' && path === '/api/admin/mind/skills') {
        const conceptTitle = cleanString(body.conceptTitle, 120);
        const rawDomain = cleanString(body.domain, 40, 'General Knowledge');
        const domain = VALID_MIND_DOMAINS.has(rawDomain) ? rawDomain : 'General Knowledge';
        const corePrinciple = cleanString(body.corePrinciple, 400);
        const explanation = cleanString(body.explanation, 1500);
        if (!conceptTitle || !corePrinciple || !explanation) {
          return json(
            {
              ok: false,
              error: 'Concept title, core principle, and explanation are required.',
            },
            400
          );
        }
        const rawAction = cleanString(body.actionType, 30, 'none');
        const skill: MindSkillRecord = {
          id: cleanString(body.id, 80) || randomUuid(),
          conceptTitle,
          domain,
          conceptTags: sanitizeStringArray(body.conceptTags, 20, 40),
          corePrinciple,
          explanation,
          howToSteps: sanitizeStringArray(body.howToSteps, 10, 220),
          actionType: VALID_MIND_ACTIONS.has(rawAction) ? rawAction : 'none',
          actionTarget: cleanString(body.actionTarget, 160) || undefined,
          source: 'admin-trained',
          updatedAt: new Date().toISOString(),
        };
        const idx = this.mindStore.trainedSkills.findIndex((s) => s.id === skill.id);
        if (idx >= 0) {
          this.mindStore.trainedSkills[idx] = skill;
        } else {
          this.mindStore.trainedSkills = [skill, ...this.mindStore.trainedSkills];
        }
        this.mindStore.disabledBuiltinIds = this.mindStore.disabledBuiltinIds.filter(
          (i) => i !== skill.id
        );
        this.saveMindStore();
        return json({ ok: true, skill });
      }

      const delSkillMatch = path.match(/^\/api\/admin\/mind\/skills\/([^/]+)$/);
      if (method === 'DELETE' && delSkillMatch) {
        const id = decodeURIComponent(delSkillMatch[1]).slice(0, 80);
        this.mindStore.trainedSkills = this.mindStore.trainedSkills.filter((s) => s.id !== id);
        if (id.startsWith('builtin-') && !this.mindStore.disabledBuiltinIds.includes(id)) {
          this.mindStore.disabledBuiltinIds.push(id);
        }
        this.saveMindStore();
        return json({ ok: true });
      }

      const promoteCandMatch = path.match(
        /^\/api\/admin\/mind\/candidates\/([^/]+)\/promote$/
      );
      if (method === 'POST' && promoteCandMatch) {
        const id = decodeURIComponent(promoteCandMatch[1]).slice(0, 80);
        const cand = this.mindStore.candidates.find((c) => c.id === id);
        if (!cand) return json({ ok: false, error: 'Insight not found.' }, 404);
        const rawDomain = cleanString(body.domain, 40, 'Community Learned');
        const tags = sanitizeStringArray(body.conceptTags, 20, 40);
        const skill: MindSkillRecord = {
          id: randomUuid(),
          conceptTitle: cleanString(body.conceptTitle, 120, cand.topic),
          domain: VALID_MIND_DOMAINS.has(rawDomain) ? rawDomain : 'Community Learned',
          conceptTags: tags.length > 0 ? tags : cand.concepts,
          corePrinciple: cleanString(body.corePrinciple, 400, cand.insightText),
          explanation: cleanString(body.explanation, 1500, cand.insightText),
          howToSteps: sanitizeStringArray(body.howToSteps, 8, 220),
          actionType: 'none',
          source: 'community-promoted',
          updatedAt: new Date().toISOString(),
        };
        cand.status = 'approved';
        this.mindStore.trainedSkills = [skill, ...this.mindStore.trainedSkills];
        this.saveMindStore();
        return json({ ok: true, skill });
      }

      const rejectCandMatch = path.match(
        /^\/api\/admin\/mind\/candidates\/([^/]+)\/reject$/
      );
      if (method === 'POST' && rejectCandMatch) {
        const id = decodeURIComponent(rejectCandMatch[1]).slice(0, 80);
        const cand = this.mindStore.candidates.find((c) => c.id === id);
        if (cand) {
          cand.status = 'rejected';
          this.saveMindStore();
        }
        return json({ ok: true });
      }

      return json({ ok: false, error: 'Unknown admin endpoint.' }, 404);
    }

    // --- MEMBERSHIP SELF-SERVICE ---
    if (method === 'GET' && path === '/api/membership/status') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok) {
        return json({
          ok: true,
          tier: 'local',
          status: 'active',
          source: 'guest',
          accountKey: '',
          isAdmin: false,
          strongAuth: false,
          planId: 'free_local',
          planName: 'Local Free (Mobile Only)',
          customerSegment: 'local',
          billingCycle: 'none',
          pricePkr: 0,
          maxDevices: 2,
          siteConfig: this.membershipStore.siteConfig,
          myRequests: [],
        });
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      const myRequests = this.membershipStore.requests
        .filter((r) => r.ownerAccountKey === caller.accountKey)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 10);
      return json({
        ok: true,
        tier: eff.tier,
        status: eff.status,
        source: eff.source,
        accountKey: caller.accountKey,
        isAdmin: caller.isAdmin,
        strongAuth: caller.strongAuth,
        planId: eff.planId,
        planName: eff.planName,
        customerSegment: eff.customerSegment,
        billingCycle: eff.billingCycle,
        pricePkr: eff.pricePkr,
        maxDevices: eff.maxDevices,
        organizationName: eff.organizationName,
        expiresAt: eff.expiresAt,
        siteConfig: eff.siteConfig,
        myRequests,
      });
    }

    if (method === 'POST' && path === '/api/membership/request') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json(
          { ok: false, error: 'Verified session required to submit a membership request.' },
          401
        );
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') return json({ ok: false, error: 'Account is suspended.' }, 403);
      const selectedPlan = resolvePlanCatalog(body.planId, 'member');
      const organizationName = cleanString(body.organizationName, 100);
      const paymentReference = cleanString(body.paymentReference, 120);
      const reason = cleanString(
        body.reason,
        400,
        `Requesting ${selectedPlan.label} (PKR ${selectedPlan.pricePkr.toLocaleString()}).`
      );
      const existingPending = this.membershipStore.requests.find(
        (r) => r.ownerAccountKey === caller.accountKey && r.status === 'pending'
      );
      const now = new Date().toISOString();
      if (existingPending) {
        existingPending.planId = selectedPlan.id;
        existingPending.planLabel = selectedPlan.label;
        existingPending.customerSegment = selectedPlan.customerSegment;
        existingPending.billingCycle = selectedPlan.billingCycle;
        existingPending.pricePkr = selectedPlan.pricePkr;
        if (organizationName) existingPending.organizationName = organizationName;
        if (paymentReference) existingPending.paymentReference = paymentReference;
        existingPending.reason = reason;
        existingPending.updatedAt = now;
        this.saveMembershipStore();
        this.notifyAdminFleet('membership-request');
        return json({ ok: true, request: existingPending, updatedPending: true });
      }
      const item: MembershipRequestItem = {
        id: randomUuid(),
        ownerAccountKey: caller.accountKey,
        displayName: caller.displayName,
        email: caller.email,
        planId: selectedPlan.id,
        planLabel: selectedPlan.label,
        customerSegment: selectedPlan.customerSegment,
        billingCycle: selectedPlan.billingCycle,
        pricePkr: selectedPlan.pricePkr,
        ...(organizationName ? { organizationName } : {}),
        ...(paymentReference ? { paymentReference } : {}),
        reason,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      this.membershipStore.requests = [item, ...this.membershipStore.requests].slice(0, 150);
      this.saveMembershipStore();
      this.notifyAdminFleet('membership-request');
      return json({ ok: true, request: item });
    }

    if (method === 'POST' && path === '/api/membership/redeem') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json(
          { ok: false, error: 'Verified session required to redeem an activation code.' },
          401
        );
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') return json({ ok: false, error: 'Account is suspended.' }, 403);
      const rawCode = cleanString(body.code, 64).toUpperCase();
      if (!rawCode) return json({ ok: false, error: 'Enter your activation code.' }, 400);
      const hash = await sha256Hex(rawCode);
      const target = this.membershipStore.codes.find((c) => safeEqualHex(c.codeHash, hash));
      if (!target || target.revoked) {
        return json({ ok: false, error: 'Invalid activation code.' }, 404);
      }
      if (Date.now() >= Date.parse(target.expiresAt)) {
        return json({ ok: false, error: 'This activation code has expired.' }, 410);
      }
      if (target.usedCount >= target.maxUses) {
        return json(
          { ok: false, error: 'This activation code has reached its usage limit.' },
          410
        );
      }
      const now = new Date().toISOString();
      target.usedCount += 1;
      const planMeta = resolvePlanCatalog(target.planId, 'member');
      const expiresAt =
        planMeta.durationDays > 0
          ? new Date(Date.now() + planMeta.durationDays * 86400 * 1000).toISOString()
          : undefined;
      this.membershipStore.memberships[caller.accountKey] = {
        accountKey: caller.accountKey,
        tier: 'member',
        status: 'active',
        source: 'code',
        planId: planMeta.id,
        customerSegment: planMeta.customerSegment,
        billingCycle: planMeta.billingCycle,
        pricePkr: planMeta.pricePkr,
        ...(expiresAt ? { expiresAt } : {}),
        updatedAt: now,
      };
      this.saveMembershipStore();
      this.recordSecurityEvent(
        'membership-changed',
        caller.accountKey,
        `Activated ${planMeta.label} via code "${target.label}"`,
        clientIp
      );
      this.notifyAdminFleet('membership-redeemed');
      return json({ ok: true, tier: 'member', planId: planMeta.id });
    }

    // --- MY DEVICES (PERSONAL MOBILE ROBOT) ---
    if (method === 'GET' && path === '/api/my-devices') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const now = Date.now();
      const devices = this.store.devices
        .filter((d) => d.ownerAccountKey === caller.accountKey)
        .map((d) => toPublicDevice(d, now));
      const securityEvents = this.membershipStore.securityEvents
        .filter((ev) => ev.actorKey === caller.accountKey || ev.detail.includes(caller.accountKey))
        .slice(0, 15);
      return json({ ok: true, devices, securityEvents });
    }

    if (method === 'POST' && path === '/api/my-devices/pair') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') return json({ ok: false, error: 'Account is suspended.' }, 403);
      if (eff.siteConfig.maintenanceMode && !caller.isAdmin) {
        return json({ ok: false, error: eff.siteConfig.maintenanceMessage }, 503);
      }
      if (
        body.agreementAccepted !== true &&
        body.agreementAccepted !== 'true' &&
        body.agreementAccepted !== 1
      ) {
        return json(
          {
            ok: false,
            error:
              'Please accept the User Agreement and Owner Authorization checkbox before generating a pairing link.',
          },
          400
        );
      }
      const ownedCount = this.store.devices.filter(
        (d) => d.ownerAccountKey === caller.accountKey
      ).length;
      if (ownedCount >= eff.maxDevices) {
        return json(
          {
            ok: false,
            error: `Your ${eff.planName} plan allows up to ${eff.maxDevices} paired mobile/device robots. Remove an older device or upgrade your plan for more slots.`,
          },
          403
        );
      }
      const label = cleanString(body.label, 80, 'My Mobile Robot');
      const rawMins = Number(body.expiresInMinutes);
      const minutes = Number.isFinite(rawMins) && rawMins >= 5 && rawMins <= 1440 ? rawMins : 30;
      const rawToken = randomHex(24);
      const pairingPin = randomPin6();
      const pinSalt = randomHex(12);
      const invite: InviteRecord = {
        id: randomUuid(),
        tokenHash: await sha256Hex(rawToken),
        ownerAccountKey: caller.accountKey,
        ownerName: caller.displayName,
        ownerEmail: caller.email,
        pinSalt,
        pinHash: await sha256Hex(`${pairingPin}:${pinSalt}`),
        failedAttempts: 0,
        scope: 'personal',
        label,
        singleUse: true,
        usedCount: 0,
        revoked: false,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + minutes * 60 * 1000).toISOString(),
      };
      this.store.invites = [invite, ...this.store.invites].slice(0, 80);
      this.saveStore();
      return json({
        ok: true,
        token: rawToken,
        pairingPin,
        pairPath: `/?pair=${rawToken}`,
        invite: { id: invite.id, label: invite.label, expiresAt: invite.expiresAt },
      });
    }

    // --- SAME-ACCOUNT DIRECT CONNECT REQUESTS (CONFIRM POPUP, NO LINK) ---
    if (method === 'POST' && path === '/api/my-devices/connect-request') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') return json({ ok: false, error: 'Account is suspended.' }, 403);
      if (eff.siteConfig.maintenanceMode && !caller.isAdmin) {
        return json({ ok: false, error: eff.siteConfig.maintenanceMessage }, 503);
      }
      const agreementOk =
        body.agreementAccepted === true ||
        body.agreementAccepted === 'true' ||
        body.agreementAccepted === 1;
      if (!agreementOk) {
        return json(
          {
            ok: false,
            error: 'Please accept the Owner Authorization & User Agreement checkbox first.',
          },
          400
        );
      }
      const ownedCount = this.store.devices.filter(
        (d) => d.ownerAccountKey === caller.accountKey
      ).length;
      if (ownedCount >= eff.maxDevices) {
        return json(
          {
            ok: false,
            error: `Your ${eff.planName} plan allows up to ${eff.maxDevices} connected devices. Remove an older device first.`,
          },
          403
        );
      }
      const rawRequesterMode = cleanString(body.requesterMode, 16, 'mobile');
      const requesterMode: 'desktop' | 'mobile' =
        rawRequesterMode === 'desktop' ? 'desktop' : 'mobile';
      const rawTargetMode = cleanString(body.targetMode, 16, 'any');
      const targetMode: 'any' | 'desktop' | 'mobile' =
        rawTargetMode === 'desktop' || rawTargetMode === 'mobile' ? rawTargetMode : 'any';

      const record: ConnectRequestRecord = {
        id: randomUuid(),
        ownerAccountKey: caller.accountKey,
        ownerEmail: caller.email,
        ownerName: caller.displayName,
        requesterSessionId: cleanString(body.requesterSessionId, 128, randomUuid()),
        requesterDeviceLabel: cleanString(
          body.requesterDeviceLabel,
          80,
          requesterMode === 'mobile' ? 'Mobile Browser' : 'Desktop Browser'
        ),
        requesterMode,
        targetMode,
        verificationCode: randomPin6(),
        status: 'pending',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      };

      const existingReqs = Array.isArray(this.store.connectRequests)
        ? this.store.connectRequests.filter((r) => Date.parse(r.expiresAt) > Date.now() - 60000)
        : [];
      this.store.connectRequests = [record, ...existingReqs].slice(0, 60);
      this.saveStore();

      this.pushToWorkspace(caller.accountKey, {
        type: 'connect:request',
        request: record,
      });

      return json({ ok: true, request: record });
    }

    if (method === 'GET' && path === '/api/my-devices/connect-requests/pending') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const now = Date.now();
      const requests = (this.store.connectRequests || []).filter(
        (r) =>
          r.ownerAccountKey === caller.accountKey &&
          r.status === 'pending' &&
          Date.parse(r.expiresAt) > now
      );
      return json({ ok: true, requests });
    }

    const connectRespondMatch = path.match(/^\/api\/my-devices\/connect-request\/([^/]+)\/respond$/);
    if (method === 'POST' && connectRespondMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const reqId = decodeURIComponent(connectRespondMatch[1]).slice(0, 128);
      const allReqs = Array.isArray(this.store.connectRequests) ? this.store.connectRequests : [];
      const target = allReqs.find((r) => r.id === reqId);

      if (!target || target.ownerAccountKey !== caller.accountKey) {
        return json({ ok: false, error: 'Connection request not found.' }, 404);
      }
      if (target.status !== 'pending') {
        return json({ ok: false, error: 'This request has already been handled.' }, 410);
      }
      if (Date.now() >= Date.parse(target.expiresAt)) {
        target.status = 'expired';
        target.resolvedAt = new Date().toISOString();
        this.store.connectRequests = allReqs;
        this.saveStore();
        return json({ ok: false, error: 'This connection request expired.' }, 410);
      }

      const action = cleanString(body.action, 16, 'decline');
      if (action === 'decline') {
        target.status = 'declined';
        target.resolvedAt = new Date().toISOString();
        this.store.connectRequests = allReqs;
        this.saveStore();
        this.pushToWorkspace(caller.accountKey, {
          type: 'connect:resolved',
          requestId: target.id,
          status: 'declined',
        });
        return json({ ok: true, status: 'declined' });
      }

      const isTrue = (v: unknown) => v === true || v === 'true' || v === 1;
      if (!isTrue(body.permissionConsent) || !isTrue(body.userAgreementAccepted)) {
        return json(
          {
            ok: false,
            error:
              'Please tick both the User Device Permission and User Agreement checkboxes to confirm.',
          },
          400
        );
      }

      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      const ownedCount = this.store.devices.filter(
        (d) => d.ownerAccountKey === caller.accountKey
      ).length;
      if (ownedCount >= eff.maxDevices) {
        return json(
          {
            ok: false,
            error: `Your ${eff.planName} plan allows up to ${eff.maxDevices} connected devices.`,
          },
          403
        );
      }

      const deviceName = cleanString(body.deviceName, 80, 'My Laptop');
      const rawKind = cleanString(body.kind, 20, 'Laptop') as DeviceKind;
      const kind: DeviceKind = VALID_DEVICE_KINDS.includes(rawKind) ? rawKind : 'Laptop';
      const deviceToken = randomHex(24);
      const nowIso = new Date().toISOString();

      const device: EnrolledDevice = {
        id: randomUuid(),
        ownerAccountKey: caller.accountKey,
        ownerEmail: caller.email,
        deviceTokenHash: await sha256Hex(deviceToken),
        deviceName,
        ownerName: caller.displayName,
        kind,
        platform: cleanString(body.platform, 80, 'Web Browser'),
        cpuCores: cleanString(body.cpuCores, 32, 'Browser'),
        memoryInfo: cleanString(body.memoryInfo, 40, 'Browser Session'),
        viewport: cleanString(body.viewport, 40, '—'),
        battery: cleanString(body.battery, 40, 'Web Session'),
        networkInfo: cleanString(body.networkInfo, 40, 'Online'),
        locked: false,
        strictConfirm: true,
        enrolledAt: nowIso,
        lastSeen: nowIso,
        commands: [],
      };

      target.status = 'approved';
      target.deviceId = device.id;
      target.resolvedAt = nowIso;
      this.store.connectRequests = allReqs;
      this.store.devices = [device, ...this.store.devices];
      this.saveStore();

      this.notifyAdminFleet('device-enrolled');
      this.pushToWorkspace(caller.accountKey, {
        type: 'device:updated',
        deviceId: device.id,
        deviceName: device.deviceName,
      });
      this.pushToWorkspace(caller.accountKey, {
        type: 'connect:resolved',
        requestId: target.id,
        status: 'approved',
        deviceId: device.id,
        deviceName: device.deviceName,
      });

      return json({
        ok: true,
        status: 'approved',
        deviceId: device.id,
        deviceToken,
        deviceName: device.deviceName,
        kind: device.kind,
      });
    }

    const myDevCmdMatch = path.match(/^\/api\/my-devices\/([^/]+)\/command$/);
    if (method === 'POST' && myDevCmdMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') return json({ ok: false, error: 'Account is suspended.' }, 403);
      const id = decodeURIComponent(myDevCmdMatch[1]).slice(0, 64);
      const device = this.store.devices.find((d) => d.id === id);
      if (!device) return json({ ok: false, error: 'Device not found.' }, 404);
      if (device.ownerAccountKey !== caller.accountKey) {
        this.recordSecurityEvent(
          'cross-account-blocked',
          caller.accountKey,
          `Blocked cross-account command attempt on device "${device.deviceName}" (${device.id})`,
          clientIp
        );
        return json(
          {
            ok: false,
            error:
              'Security Violation Blocked: You can only control devices paired to your own account.',
          },
          403
        );
      }
      if (device.locked) {
        this.recordSecurityEvent(
          'locked-command-blocked',
          caller.accountKey,
          `Blocked command while device "${device.deviceName}" is Security Locked`,
          clientIp
        );
        return json(
          {
            ok: false,
            error: 'Device Control Lock is ON. Unlock this device before sending commands.',
          },
          423
        );
      }
      const type = cleanString(body.type, 32) as RemoteCommandType;
      const title = cleanString(body.title, 80, 'CTRL Mobile Command');
      const payload = cleanString(body.payload, 500);
      if (!VALID_CMD_TYPES.includes(type)) return json({ ok: false, error: 'Invalid command type.' }, 400);
      if (type === 'open-url' && !isValidHttpUrl(payload)) {
        return json({ ok: false, error: 'URL commands must use http:// or https://.' }, 400);
      }
      if (type === 'launch-app' && !isSafeAppLaunchUri(payload)) {
        return json({ ok: false, error: 'App URI scheme is missing or disallowed.' }, 400);
      }
      if (
        type !== 'vibrate' &&
        type !== 'ring-siren' &&
        type !== 'screen-flash' &&
        type !== 'request-location' &&
        !payload
      ) {
        return json({ ok: false, error: 'Command payload is required.' }, 400);
      }
      const cmd: RemoteCommand = {
        id: randomUuid(),
        type,
        title,
        payload: payload || type,
        status: 'queued',
        createdAt: new Date().toISOString(),
      };
      if (this.pushToDevice(device.id, { type: 'commands', commands: [cmd] })) {
        cmd.status = 'delivered';
      }
      device.commands = [cmd, ...device.commands].slice(0, 25);
      this.saveStore();
      return json({ ok: true, command: cmd });
    }

    const myDevLockMatch = path.match(/^\/api\/my-devices\/([^/]+)\/lock$/);
    if (method === 'POST' && myDevLockMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const id = decodeURIComponent(myDevLockMatch[1]).slice(0, 64);
      const device = this.store.devices.find((d) => d.id === id);
      if (!device) return json({ ok: false, error: 'Device not found.' }, 404);
      if (device.ownerAccountKey !== caller.accountKey) {
        return json({ ok: false, error: 'Not authorized for this device.' }, 403);
      }
      device.locked = typeof body.locked === 'boolean' ? body.locked : !device.locked;
      this.saveStore();
      this.pushToDevice(device.id, { type: 'device-lock-changed', locked: device.locked });
      return json({ ok: true, locked: device.locked });
    }

    const myDelDevMatch = path.match(/^\/api\/my-devices\/([^/]+)$/);
    if (method === 'DELETE' && myDelDevMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const id = decodeURIComponent(myDelDevMatch[1]).slice(0, 64);
      const target = this.store.devices.find((d) => d.id === id);
      if (!target) return json({ ok: false, error: 'Device not found.' }, 404);
      if (target.ownerAccountKey !== caller.accountKey) {
        return json({ ok: false, error: 'Not authorized for this device.' }, 403);
      }
      this.store.devices = this.store.devices.filter((d) => d.id !== id);
      this.saveStore();
      const activeSet = this.deviceSockets.get(id);
      if (activeSet) {
        for (const ws of activeSet) {
          this.sendWsJson(ws, { type: 'device-revoked' });
          ws.close();
        }
        this.deviceSockets.delete(id);
      }
      this.recordSecurityEvent(
        'device-revoked',
        caller.accountKey,
        `Owner revoked device "${target.deviceName}" (${id})`,
        clientIp
      );
      this.notifyAdminFleet('device-removed');
      return json({ ok: true });
    }

    // --- PUBLIC PAIR INVITE CHECK & COMPLETE ---
    const pairCheckMatch = path.match(/^\/api\/(?:invites|pair)\/([^/]+)$/);
    if (method === 'GET' && pairCheckMatch) {
      const rawToken = decodeURIComponent(pairCheckMatch[1]).trim().slice(0, 128);
      if (!rawToken) return json({ ok: false, error: 'Missing pairing token.' }, 400);
      const tokenHash = await sha256Hex(rawToken);
      const invite = this.store.invites.find((i) => i.tokenHash === tokenHash);
      if (!invite) return json({ ok: false, error: 'Pairing link not found.' }, 404);
      if (invite.revoked) {
        return json(
          { ok: false, error: 'This pairing link was revoked or locked after failed PIN checks.' },
          410
        );
      }
      if (Date.now() >= Date.parse(invite.expiresAt)) {
        return json({ ok: false, error: 'This pairing link has expired.' }, 410);
      }
      if (invite.singleUse && invite.usedCount >= 1) {
        return json({ ok: false, error: 'This single-use pairing link was already used.' }, 410);
      }
      return json({
        ok: true,
        invite: {
          label: invite.label,
          ownerName: invite.ownerName || 'CTRL Account Owner',
          requiresPin: Boolean(invite.pinHash),
          expiresAt: invite.expiresAt,
          singleUse: invite.singleUse,
        },
      });
    }

    if (method === 'POST' && (path === '/api/enroll' || path === '/api/pair/complete')) {
      const rawToken = cleanString(body.token, 128);
      const isConsentTrue = (v: unknown) => v === true || v === 'true' || v === 1;
      const hasSplitFields =
        body.permissionConsent !== undefined || body.userAgreementAccepted !== undefined;
      const bothSplitAccepted =
        isConsentTrue(body.permissionConsent) && isConsentTrue(body.userAgreementAccepted);
      const legacyAccepted = !hasSplitFields && isConsentTrue(body.consent);
      if (!bothSplitAccepted && !legacyAccepted) {
        return json(
          {
            ok: false,
            error:
              'Please tick both the User Device Permission and User Agreement checkboxes to pair this device.',
          },
          400
        );
      }
      const tokenHash = await sha256Hex(rawToken);
      const invite = this.store.invites.find((i) => i.tokenHash === tokenHash);
      if (!invite || invite.revoked || Date.now() >= Date.parse(invite.expiresAt)) {
        return json({ ok: false, error: 'Pairing link is invalid, revoked, or expired.' }, 410);
      }
      if (invite.singleUse && invite.usedCount >= 1) {
        return json({ ok: false, error: 'This single-use pairing link has already been used.' }, 410);
      }
      if (invite.pinHash && invite.pinSalt) {
        const providedPin = cleanString(body.pin, 16);
        const pinDigest = await sha256Hex(`${providedPin}:${invite.pinSalt}`);
        if (providedPin.length < 4 || !safeEqualHex(pinDigest, invite.pinHash)) {
          invite.failedAttempts = (invite.failedAttempts || 0) + 1;
          const lockedOut = invite.failedAttempts >= 5;
          if (lockedOut) invite.revoked = true;
          this.saveStore();
          this.recordSecurityEvent(
            lockedOut ? 'pair-lockout' : 'pair-pin-failed',
            invite.ownerAccountKey || 'admin',
            lockedOut
              ? `Pairing link "${invite.label}" locked after 5 failed PIN attempts`
              : `Incorrect pairing PIN attempt (${invite.failedAttempts}/5) for "${invite.label}"`,
            clientIp
          );
          return json(
            {
              ok: false,
              error: lockedOut
                ? 'Pairing link locked after 5 incorrect PIN attempts. Generate a fresh link from your dashboard.'
                : `Incorrect 6-digit Pairing PIN. ${5 - invite.failedAttempts} attempt(s) remaining.`,
            },
            403
          );
        }
      }
      const deviceName = cleanString(body.deviceName, 80);
      if (!deviceName) return json({ ok: false, error: 'Please enter a name for this device.' }, 400);
      const rawKind = cleanString(body.kind, 20, 'Mobile') as DeviceKind;
      const deviceToken = randomHex(24);
      const now = new Date().toISOString();
      const ownerAccountKey = invite.ownerAccountKey || 'admin';
      const device: EnrolledDevice = {
        id: randomUuid(),
        ownerAccountKey,
        ownerEmail: invite.ownerEmail,
        deviceTokenHash: await sha256Hex(deviceToken),
        deviceName,
        ownerName: cleanString(body.ownerName, 60, invite.ownerName || 'Device Owner'),
        kind: VALID_DEVICE_KINDS.includes(rawKind) ? rawKind : 'Mobile',
        platform: cleanString(body.platform, 80, 'Web Client'),
        cpuCores: cleanString(body.cpuCores, 32, 'Unknown'),
        memoryInfo: cleanString(body.memoryInfo, 40, 'Unavailable'),
        viewport: cleanString(body.viewport, 40, '—'),
        battery: cleanString(body.battery, 40, 'Unavailable'),
        networkInfo: cleanString(body.networkInfo, 40, 'Online'),
        locked: false,
        strictConfirm: body.strictConfirm !== false,
        apps: sanitizeMobileApps(body.apps),
        enrolledAt: now,
        lastSeen: now,
        commands: [],
      };
      invite.usedCount += 1;
      this.store.devices = [device, ...this.store.devices];
      this.saveStore();
      this.notifyAdminFleet('device-enrolled');
      this.pushToWorkspace(ownerAccountKey, {
        type: 'device:updated',
        deviceId: device.id,
        deviceName: device.deviceName,
      });
      return json({
        ok: true,
        deviceId: device.id,
        deviceToken,
        deviceName: device.deviceName,
        ownerName: device.ownerName,
      });
    }

    // --- ENROLLED DEVICE ENDPOINTS ---
    if (path.startsWith('/api/device/')) {
      const token = this.getBearer(request);
      if (!token) return json({ ok: false, error: 'Missing device token.' }, 401);
      const tokenHash = await sha256Hex(token);
      const device = this.store.devices.find((d) => d.deviceTokenHash === tokenHash);

      if (method === 'POST' && path === '/api/device/disconnect') {
        if (device) {
          this.store.devices = this.store.devices.filter((d) => d.deviceTokenHash !== tokenHash);
          this.saveStore();
          const activeSet = this.deviceSockets.get(device.id);
          if (activeSet) {
            for (const ws of activeSet) ws.close();
            this.deviceSockets.delete(device.id);
          }
          this.pushToWorkspace(device.ownerAccountKey, {
            type: 'device:updated',
            deviceId: device.id,
          });
          this.notifyAdminFleet('device-disconnected');
        }
        return json({ ok: true });
      }

      if (!device) {
        return json({ ok: false, error: 'Device disconnected or revoked.' }, 401);
      }

      if (method === 'POST' && path === '/api/device/heartbeat') {
        device.lastSeen = new Date().toISOString();
        if (typeof body.viewport === 'string') {
          device.viewport = cleanString(body.viewport, 40, device.viewport);
        }
        if (typeof body.battery === 'string') {
          device.battery = cleanString(body.battery, 40, device.battery);
        }
        if (typeof body.networkInfo === 'string') {
          device.networkInfo = cleanString(body.networkInfo, 40, 'Online');
        }
        const pending = device.locked
          ? []
          : device.commands.filter((c) => c.status === 'queued');
        for (const c of pending) c.status = 'delivered';
        this.saveStore();
        return json({
          ok: true,
          deviceName: device.deviceName,
          locked: Boolean(device.locked),
          commands: pending,
        });
      }

      if (method === 'POST' && path === '/api/device/apps') {
        device.apps = sanitizeMobileApps(body.apps);
        device.lastSeen = new Date().toISOString();
        this.saveStore();
        this.pushToWorkspace(device.ownerAccountKey, {
          type: 'device:updated',
          deviceId: device.id,
          deviceName: device.deviceName,
        });
        return json({ ok: true, count: device.apps.length });
      }

      if (method === 'POST' && path === '/api/device/messages/sync') {
        if (body.userConsent !== true && body.userConsent !== 'true' && body.userConsent !== 1) {
          return json(
            { ok: false, error: 'User permission checkbox is required before syncing a message.' },
            400
          );
        }
        const { app: appKey, appLabel } = this.normalizeSyncedApp(body.app);
        const contactName = cleanString(body.sender || body.contactName, 80);
        const contactHandle = cleanString(body.contact || body.contactHandle, 120);
        const text = cleanString(body.text || body.message, 2000);
        const direction = body.direction === 'outbound' ? 'outbound' : 'inbound';
        if (!text) return json({ ok: false, error: 'Message text is required.' }, 400);

        device.lastSeen = new Date().toISOString();
        this.saveStore();
        const saved = this.upsertSyncedChatMessage({
          ownerAccountKey: device.ownerAccountKey,
          app: appKey,
          appLabel,
          contactName: contactName || contactHandle || `${appLabel} Contact`,
          contactHandle,
          text,
          direction,
          senderName: direction === 'inbound' ? contactName || contactHandle || appLabel : device.deviceName,
          deliveryChannel: 'notification-sync',
          status: direction === 'inbound' ? 'received' : 'sent',
          deviceId: device.id,
          deviceName: device.deviceName,
          incrementUnread: direction === 'inbound',
        });
        return json({ ok: true, threadId: saved.thread.id, messageId: saved.message.id });
      }

      if (method === 'POST' && path === '/api/device/location') {
        const lat = Number(body.lat);
        const lng = Number(body.lng);
        const accuracy = Number(body.accuracy) || 0;
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          return json({ ok: false, error: 'Invalid coordinates.' }, 400);
        }
        device.lastLocation = {
          lat,
          lng,
          accuracy: Math.round(accuracy),
          updatedAt: new Date().toISOString(),
        };
        device.lastSeen = device.lastLocation.updatedAt;
        this.saveStore();
        this.pushToWorkspace(device.ownerAccountKey, {
          type: 'device:updated',
          deviceId: device.id,
          deviceName: device.deviceName,
        });
        return json({ ok: true, lastLocation: device.lastLocation });
      }

      if (method === 'POST' && path === '/api/device/security') {
        if (typeof body.strictConfirm === 'boolean') {
          device.strictConfirm = body.strictConfirm;
          this.saveStore();
          this.pushToWorkspace(device.ownerAccountKey, {
            type: 'device:updated',
            deviceId: device.id,
            deviceName: device.deviceName,
          });
        }
        return json({ ok: true, strictConfirm: device.strictConfirm !== false });
      }

      const ackMatch = path.match(/^\/api\/device\/commands\/([^/]+)\/ack$/);
      if (method === 'POST' && ackMatch) {
        const cmdId = decodeURIComponent(ackMatch[1]).slice(0, 64);
        const cmd = device.commands.find((c) => c.id === cmdId);
        if (cmd) {
          cmd.status = 'executed';
          cmd.executedAt = new Date().toISOString();
          this.saveStore();
          this.pushToWorkspace(device.ownerAccountKey, {
            type: 'device:updated',
            deviceId: device.id,
            deviceName: device.deviceName,
          });
        }
        return json({ ok: true });
      }
    }

    // --- CONNECTOR HTTPS PROBE ---
    if (method === 'POST' && path === '/api/connectors/probe') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json(
          { ok: false, error: 'Sign in required to run server-side HTTPS connector probes.' },
          401
        );
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') return json({ ok: false, error: 'Account is suspended.' }, 403);
      if (eff.siteConfig.localMobileOnlyMode && eff.tier === 'local') {
        return json({ ok: false, error: 'Pro Membership required to probe external REST APIs.' }, 403);
      }
      const rawUrl = cleanString(body.url, 1000);
      const rawMethod = cleanString(body.method, 10, 'GET').toUpperCase();
      const probeMethod = rawMethod === 'POST' ? 'POST' : 'GET';
      const rawPayload = typeof body.payload === 'string' ? body.payload.slice(0, 8192) : undefined;
      const validation = validatePublicHttpsEndpoint(rawUrl);
      if (!validation.ok) return json({ ok: false, error: validation.error }, 400);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const start = Date.now();
      try {
        const resp = await fetch(validation.url.toString(), {
          method: probeMethod,
          redirect: 'manual',
          signal: controller.signal,
          headers:
            probeMethod === 'POST' && rawPayload
              ? { 'Content-Type': 'application/json', 'User-Agent': 'CTRL-Connector/2.0' }
              : { 'User-Agent': 'CTRL-Connector/2.0' },
          body: probeMethod === 'POST' && rawPayload ? rawPayload : undefined,
        });
        const latencyMs = Date.now() - start;
        const text = await resp.text();
        const titleMatch = text.match(/<title[^>]*>([^<]{1,180})<\/title>/i);
        return json({
          ok: resp.ok,
          status: resp.status,
          statusText: resp.statusText,
          latencyMs,
          contentType: resp.headers.get('content-type') || 'unknown',
          pageTitle: titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : undefined,
          preview: text.slice(0, 1500),
        });
      } catch (err) {
        return json(
          {
            ok: false,
            error:
              err instanceof Error && err.name === 'AbortError'
                ? 'Request timed out after 5 seconds.'
                : 'Target endpoint could not be reached.',
          },
          502
        );
      } finally {
        clearTimeout(timer);
      }
    }

    // --- CTRL MIND ---
    if (method === 'GET' && path === '/api/mind/skills') {
      return json({
        ok: true,
        trainedSkills: this.mindStore.trainedSkills,
        disabledBuiltinIds: this.mindStore.disabledBuiltinIds,
      });
    }

    if (method === 'POST' && path === '/api/mind/learn-candidate') {
      const insightText = cleanString(body.insightText, 550);
      if (!isSafeInformativeInsight(insightText)) {
        return json({ ok: false, error: 'Insight rejected by safety or quality filter.' }, 400);
      }
      const prefix = insightText.toLowerCase().slice(0, 60);
      if (
        this.mindStore.candidates.some((c) => c.insightText.toLowerCase().slice(0, 60) === prefix)
      ) {
        return json({ ok: true, deduplicated: true });
      }
      const candidate: MindCandidateRecord = {
        id: randomUuid(),
        topic: cleanString(body.topic, 80, 'Operator Insight'),
        insightText,
        concepts: sanitizeStringArray(body.concepts, 12, 32),
        qualityReason: cleanString(body.qualityReason, 140, 'Captured informative dialogue insight'),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      this.mindStore.candidates = [candidate, ...this.mindStore.candidates].slice(0, 80);
      this.saveMindStore();
      return json({ ok: true, candidateId: candidate.id });
    }

    // --- ACCOUNT SYNC ---
    if (method === 'POST' && path === '/api/account/sync') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok) {
        return json({ ok: false, error: 'Missing account session key.' }, 400);
      }
      const now = new Date().toISOString();
      const rawWs = (body.workspace && typeof body.workspace === 'object'
        ? body.workspace
        : {}) as Record<string, unknown>;
      const existing = this.accountsStore.find((r) => r.accountKey === caller.accountKey);
      const nextRecord: StoredAccountSnapshot = {
        accountKey: caller.accountKey,
        authMode: caller.accountKey.startsWith('fb_') ? 'google' : 'operator',
        uid: caller.accountKey.startsWith('fb_') ? caller.accountKey.slice(3) : undefined,
        email: caller.email,
        displayName: cleanString(body.displayName, 80, caller.displayName),
        providerId: caller.accountKey.startsWith('fb_')
          ? cleanString(body.providerId, 40, 'google.com')
          : 'operator-session',
        platform: cleanString(body.platform, 80, 'Web Client'),
        accountCreatedAt: cleanString(
          body.accountCreatedAt,
          64,
          existing?.accountCreatedAt || existing?.firstSeenAt || now
        ),
        firstSeenAt: existing?.firstSeenAt || now,
        lastLoginAt: cleanString(body.lastLoginAt, 64, existing?.lastLoginAt || now),
        lastActiveAt: now,
        workspace: rawWs,
      };
      this.accountsStore = [
        nextRecord,
        ...this.accountsStore.filter((r) => r.accountKey !== caller.accountKey),
      ].slice(0, 200);
      this.saveAccountsStore();
      return json({ ok: true, accountKey: caller.accountKey });
    }

    // --- CTRL MAIL ---
    if (method === 'GET' && path === '/api/mail/inbox') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const inbox = this.mailStore
        .filter((m) => m.ownerAccountKey === caller.accountKey && m.direction === 'inbound')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const sent = this.mailStore
        .filter((m) => m.ownerAccountKey === caller.accountKey && m.direction === 'outbound')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const directoryMap = new Map<
        string,
        { address: string; displayName: string; accountKey: string }
      >();
      for (const acc of this.accountsStore) {
        const addr = acc.email
          ? acc.email.toLowerCase()
          : buildCtrlMailAddress(acc.displayName, acc.accountKey);
        if (!directoryMap.has(addr)) {
          directoryMap.set(addr, {
            address: addr,
            displayName: acc.displayName,
            accountKey: acc.accountKey,
          });
        }
        const ctrlAlias = buildCtrlMailAddress(acc.email || acc.displayName, acc.accountKey);
        if (!directoryMap.has(ctrlAlias)) {
          directoryMap.set(ctrlAlias, {
            address: ctrlAlias,
            displayName: `${acc.displayName} (CTRL)`,
            accountKey: acc.accountKey,
          });
        }
      }
      return json({
        ok: true,
        myAddress: caller.email || caller.ctrlAddress,
        ctrlAlias: caller.ctrlAddress,
        inbox,
        sent,
        directory: Array.from(directoryMap.values()).slice(0, 60),
      });
    }

    if (method === 'POST' && path === '/api/mail/send') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const toAddress = cleanString(body.toAddress, 160).toLowerCase();
      const subject = cleanString(body.subject, 160);
      const mailBody = cleanString(body.body, 5000);
      if (!toAddress || !toAddress.includes('@')) {
        return json({ ok: false, error: 'Valid recipient address is required.' }, 400);
      }
      if (!subject && !mailBody) {
        return json({ ok: false, error: 'Subject or message body is required.' }, 400);
      }
      const fromAddress = caller.email || caller.ctrlAddress;
      const now = new Date().toISOString();
      const recipientKeys = new Set<string>();
      for (const acc of this.accountsStore) {
        const accEmail = acc.email?.toLowerCase();
        const accCtrl = buildCtrlMailAddress(
          acc.email || acc.displayName,
          acc.accountKey
        ).toLowerCase();
        if (accEmail === toAddress || accCtrl === toAddress) {
          recipientKeys.add(acc.accountKey);
        }
      }
      const deliveredInternally = recipientKeys.size > 0;
      const outbound: StoredCtrlMailMessage = {
        id: randomUuid(),
        fromAddress,
        fromName: caller.displayName,
        toAddress,
        subject: subject || 'No Subject',
        body: mailBody,
        ownerAccountKey: caller.accountKey,
        direction: 'outbound',
        deliveryStatus: deliveredInternally ? 'delivered-internal' : 'dispatched-ctrl-node',
        read: true,
        createdAt: now,
      };
      const nextMsgs: StoredCtrlMailMessage[] = [outbound];
      for (const targetKey of recipientKeys) {
        const inbound: StoredCtrlMailMessage = {
          id: randomUuid(),
          fromAddress,
          fromName: caller.displayName,
          toAddress,
          subject: subject || 'No Subject',
          body: mailBody,
          ownerAccountKey: targetKey,
          direction: 'inbound',
          deliveryStatus: 'delivered-internal',
          read: false,
          createdAt: now,
        };
        nextMsgs.push(inbound);
        this.pushToWorkspace(targetKey, { type: 'mail:received', message: inbound });
      }
      this.mailStore = [...nextMsgs, ...this.mailStore].slice(0, 600);
      this.saveMailStore();
      return json({ ok: true, message: outbound, deliveredInternally });
    }

    const mailReadMatch = path.match(/^\/api\/mail\/([^/]+)\/read$/);
    if (method === 'POST' && mailReadMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const id = decodeURIComponent(mailReadMatch[1]).slice(0, 80);
      const target = this.mailStore.find(
        (m) => m.id === id && m.ownerAccountKey === caller.accountKey
      );
      if (target) {
        target.read = true;
        this.saveMailStore();
      }
      return json({ ok: true });
    }

    const mailDelMatch = path.match(/^\/api\/mail\/([^/]+)$/);
    if (method === 'DELETE' && mailDelMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const id = decodeURIComponent(mailDelMatch[1]).slice(0, 80);
      this.mailStore = this.mailStore.filter(
        (m) => !(m.id === id && m.ownerAccountKey === caller.accountKey)
      );
      this.saveMailStore();
      return json({ ok: true });
    }

    // --- AUTOMATION SCHEDULES & WEBHOOKS ---
    if (method === 'GET' && path === '/api/automation/schedules') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      return json({
        ok: true,
        schedules: this.schedulesStore.filter((s) => s.ownerAccountKey === caller.accountKey),
      });
    }

    if (method === 'POST' && path === '/api/automation/schedules') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const name = cleanString(body.name, 100);
      const target = cleanString(body.target, 400);
      const rawAction = cleanString(body.actionType, 30) as BackgroundActionType;
      const validActions: BackgroundActionType[] = [
        'http-webhook',
        'create-task',
        'create-note',
        'ctrl-alert',
      ];
      const actionType = validActions.includes(rawAction) ? rawAction : 'ctrl-alert';
      if (!name || !target) return json({ ok: false, error: 'Name and target are required.' }, 400);
      if (actionType === 'http-webhook') {
        const check = validatePublicHttpsEndpoint(target);
        if (!check.ok) return json({ ok: false, error: check.error }, 400);
      }
      const intervalMinutes = Math.min(
        1440,
        Math.max(1, Math.round(Number(body.intervalMinutes) || 15))
      );
      const now = Date.now();
      const sched: StoredBackgroundSchedule = {
        id: randomUuid(),
        ownerAccountKey: caller.accountKey,
        name,
        description: cleanString(
          body.description,
          240,
          'Runs continuously on CTRL edge scheduler even when tab is closed.'
        ),
        actionType,
        target,
        intervalMinutes,
        enabled: true,
        createdAt: new Date(now).toISOString(),
        nextRunAt: new Date(now + intervalMinutes * 60000).toISOString(),
        runHistory: [],
      };
      this.schedulesStore = [sched, ...this.schedulesStore].slice(0, 200);
      this.saveSchedulesStore();
      return json({ ok: true, schedule: sched });
    }

    const schedActionMatch = path.match(
      /^\/api\/automation\/schedules\/([^/]+)\/(toggle|run)$/
    );
    if (method === 'POST' && schedActionMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const id = decodeURIComponent(schedActionMatch[1]).slice(0, 80);
      const op = schedActionMatch[2];
      const target = this.schedulesStore.find(
        (s) => s.id === id && s.ownerAccountKey === caller.accountKey
      );
      if (!target) return json({ ok: false, error: 'Schedule not found.' }, 404);
      if (op === 'toggle') {
        target.enabled = !target.enabled;
        if (target.enabled) {
          target.nextRunAt = new Date(
            Date.now() + target.intervalMinutes * 60000
          ).toISOString();
        }
        this.saveSchedulesStore();
        return json({ ok: true, schedule: target });
      }
      const entry = await this.executeBackgroundSchedule(target);
      target.lastRunAt = entry.ranAt;
      target.nextRunAt = new Date(Date.now() + target.intervalMinutes * 60000).toISOString();
      target.runHistory = [entry, ...target.runHistory].slice(0, 15);
      this.saveSchedulesStore();
      this.pushToWorkspace(target.ownerAccountKey, {
        type: 'scheduler:run',
        scheduleId: target.id,
        name: target.name,
        actionType: target.actionType,
        target: target.target,
        entry,
      });
      return json({ ok: true, schedule: target, entry });
    }

    const schedDelMatch = path.match(/^\/api\/automation\/schedules\/([^/]+)$/);
    if (method === 'DELETE' && schedDelMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const id = decodeURIComponent(schedDelMatch[1]).slice(0, 80);
      this.schedulesStore = this.schedulesStore.filter(
        (s) => !(s.id === id && s.ownerAccountKey === caller.accountKey)
      );
      this.saveSchedulesStore();
      return json({ ok: true });
    }

    if (method === 'GET' && path === '/api/automation/hooks') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      return json({
        ok: true,
        hooks: this.hooksStore
          .filter((h) => h.ownerAccountKey === caller.accountKey)
          .map(toPublicHook),
      });
    }

    if (method === 'POST' && path === '/api/automation/hooks') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const name = cleanString(body.name, 100);
      if (!name) return json({ ok: false, error: 'Webhook name is required.' }, 400);
      const rawAction = cleanString(body.actionType, 30) as WebhookActionType;
      const validActions: WebhookActionType[] = ['ctrl-alert', 'create-task', 'create-note'];
      const secret = `ctrl_wh_${randomHex(20)}`;
      const hook: StoredWebhookEndpoint = {
        id: randomUuid(),
        ownerAccountKey: caller.accountKey,
        name,
        actionType: validActions.includes(rawAction) ? rawAction : 'ctrl-alert',
        secretHash: await sha256Hex(secret),
        enabled: true,
        triggerCount: 0,
        recentEvents: [],
        createdAt: new Date().toISOString(),
      };
      this.hooksStore = [hook, ...this.hooksStore].slice(0, 200);
      this.saveHooksStore();
      return json({ ok: true, hook: toPublicHook(hook), secret });
    }

    const hookActionMatch = path.match(
      /^\/api\/automation\/hooks\/([^/]+)\/(rotate|toggle|test)$/
    );
    if (method === 'POST' && hookActionMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const id = decodeURIComponent(hookActionMatch[1]).slice(0, 80);
      const op = hookActionMatch[2];
      const target = this.hooksStore.find(
        (h) => h.id === id && h.ownerAccountKey === caller.accountKey
      );
      if (!target) return json({ ok: false, error: 'Webhook not found.' }, 404);
      if (op === 'rotate') {
        const secret = `ctrl_wh_${randomHex(20)}`;
        target.secretHash = await sha256Hex(secret);
        this.saveHooksStore();
        return json({ ok: true, hook: toPublicHook(target), secret });
      }
      if (op === 'toggle') {
        target.enabled = !target.enabled;
        this.saveHooksStore();
        return json({ ok: true, hook: toPublicHook(target) });
      }
      const receivedAt = new Date().toISOString();
      const summary = cleanString(
        body.message || body.summary,
        240,
        `Test event verified for "${target.name}"`
      );
      const eventEntry: StoredWebhookEvent = {
        id: randomUuid(),
        sourceIp: 'workspace-test',
        summary,
        receivedAt,
      };
      target.triggerCount += 1;
      target.lastTriggeredAt = receivedAt;
      target.recentEvents = [eventEntry, ...target.recentEvents].slice(0, 15);
      this.saveHooksStore();
      this.pushToWorkspace(target.ownerAccountKey, {
        type: 'webhook:triggered',
        hookId: target.id,
        name: target.name,
        actionType: target.actionType,
        summary,
        receivedAt,
      });
      return json({ ok: true, hook: toPublicHook(target), event: eventEntry });
    }

    const hookDelMatch = path.match(/^\/api\/automation\/hooks\/([^/]+)$/);
    if (method === 'DELETE' && hookDelMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const id = decodeURIComponent(hookDelMatch[1]).slice(0, 80);
      this.hooksStore = this.hooksStore.filter(
        (h) => !(h.id === id && h.ownerAccountKey === caller.accountKey)
      );
      this.saveHooksStore();
      return json({ ok: true });
    }

    const publicHookMatch = path.match(/^\/api\/hooks\/([^/]+)$/);
    if (method === 'POST' && publicHookMatch) {
      const id = decodeURIComponent(publicHookMatch[1]).slice(0, 80);
      const target = this.hooksStore.find((h) => h.id === id);
      if (!target) return json({ ok: false, error: 'Webhook endpoint not found.' }, 404);
      if (!target.enabled) return json({ ok: false, error: 'Webhook endpoint is paused.' }, 403);
      const providedSecret =
        cleanString(request.headers.get('X-CTRL-Hook-Secret'), 140) ||
        this.getBearer(request) ||
        cleanString(url.searchParams.get('secret'), 140);
      const providedHash = providedSecret ? await sha256Hex(providedSecret) : '';
      if (!providedSecret || !safeEqualHex(providedHash, target.secretHash)) {
        return json({ ok: false, error: 'Invalid or missing webhook secret.' }, 401);
      }
      const candidate = body.message ?? body.event ?? body.title ?? body.status;
      const summary =
        typeof candidate === 'string' && candidate.trim()
          ? candidate.trim().slice(0, 260)
          : Object.keys(body).length
            ? JSON.stringify(body).slice(0, 260)
            : `External POST signal received by "${target.name}"`;
      const receivedAt = new Date().toISOString();
      const eventEntry: StoredWebhookEvent = {
        id: randomUuid(),
        sourceIp: clientIp,
        summary,
        receivedAt,
      };
      target.triggerCount += 1;
      target.lastTriggeredAt = receivedAt;
      target.recentEvents = [eventEntry, ...target.recentEvents].slice(0, 15);
      this.saveHooksStore();
      this.pushToWorkspace(target.ownerAccountKey, {
        type: 'webhook:triggered',
        hookId: target.id,
        name: target.name,
        actionType: target.actionType,
        summary,
        receivedAt,
      });
      return json({
        ok: true,
        hookId: target.id,
        receivedAt,
        actionType: target.actionType,
      });
    }

    // --- TEAM WORKSPACE RBAC ---
    if (method === 'GET' && path === '/api/team') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      let ownTeam = this.teamsStore.find((t) => t.ownerAccountKey === caller.accountKey);
      if (!ownTeam) {
        const mInfo = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
        ownTeam = {
          ownerAccountKey: caller.accountKey,
          ownerDisplayName: caller.displayName,
          ownerEmail: caller.email,
          organizationName: mInfo.organizationName || `${caller.displayName}'s Organization`,
          members: [],
          updatedAt: new Date().toISOString(),
        };
      }
      const callerEmail = (caller.email || '').trim().toLowerCase();
      const memberOf = this.teamsStore
        .filter(
          (t) =>
            t.ownerAccountKey !== caller.accountKey &&
            callerEmail &&
            t.members.some((m) => m.emailOrHandle.trim().toLowerCase() === callerEmail)
        )
        .map((t) => {
          const match = t.members.find(
            (m) => m.emailOrHandle.trim().toLowerCase() === callerEmail
          );
          return {
            organizationName: t.organizationName,
            ownerDisplayName: t.ownerDisplayName,
            role: match?.role || 'viewer',
            addedAt: match?.addedAt || t.updatedAt,
          };
        });
      return json({ ok: true, workspace: ownTeam, memberOf });
    }

    if (method === 'POST' && path === '/api/team/organization') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const orgName = cleanString(body.organizationName, 90);
      if (!orgName || orgName.length < 2) {
        return json(
          { ok: false, error: 'Organization name must be at least 2 characters.' },
          400
        );
      }
      const now = new Date().toISOString();
      let ownTeam = this.teamsStore.find((t) => t.ownerAccountKey === caller.accountKey);
      if (!ownTeam) {
        ownTeam = {
          ownerAccountKey: caller.accountKey,
          ownerDisplayName: caller.displayName,
          ownerEmail: caller.email,
          organizationName: orgName,
          members: [],
          updatedAt: now,
        };
        this.teamsStore.unshift(ownTeam);
      } else {
        ownTeam.organizationName = orgName;
        ownTeam.ownerDisplayName = caller.displayName;
        ownTeam.updatedAt = now;
      }
      this.teamsStore = this.teamsStore.slice(0, 200);
      this.saveTeamsStore();
      return json({ ok: true, workspace: ownTeam });
    }

    if (method === 'POST' && path === '/api/team/members') {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const emailOrHandle = cleanString(body.emailOrHandle, 120).toLowerCase();
      if (!emailOrHandle || emailOrHandle.length < 3) {
        return json({ ok: false, error: 'Enter a valid teammate email or handle.' }, 400);
      }
      const displayName = cleanString(body.displayName, 80) || emailOrHandle;
      const rawRole = cleanString(body.role, 20) as TeamRole;
      const validRoles = new Set<TeamRole>(['admin', 'operator', 'viewer']);
      const role: TeamRole = validRoles.has(rawRole) ? rawRole : 'operator';
      const now = new Date().toISOString();
      let ownTeam = this.teamsStore.find((t) => t.ownerAccountKey === caller.accountKey);
      if (!ownTeam) {
        ownTeam = {
          ownerAccountKey: caller.accountKey,
          ownerDisplayName: caller.displayName,
          ownerEmail: caller.email,
          organizationName: `${caller.displayName}'s Organization`,
          members: [],
          updatedAt: now,
        };
        this.teamsStore.unshift(ownTeam);
      }
      if (ownTeam.members.some((m) => m.emailOrHandle.toLowerCase() === emailOrHandle)) {
        return json({ ok: false, error: 'This teammate is already in your organization.' }, 400);
      }
      if (ownTeam.members.length >= 50) {
        return json({ ok: false, error: 'Maximum 50 teammates per company workspace.' }, 400);
      }
      const member: StoredTeamMember = {
        id: randomUuid(),
        emailOrHandle,
        displayName,
        role,
        status: emailOrHandle.includes('@') ? 'active' : 'pending',
        addedAt: now,
      };
      ownTeam.members = [member, ...ownTeam.members];
      ownTeam.updatedAt = now;
      this.teamsStore = this.teamsStore.slice(0, 200);
      this.saveTeamsStore();
      return json({ ok: true, workspace: ownTeam, member });
    }

    const rolePatchMatch = path.match(/^\/api\/team\/members\/([^/]+)\/role$/);
    if (method === 'PATCH' && rolePatchMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const memberId = decodeURIComponent(rolePatchMatch[1]).slice(0, 80);
      const rawRole = cleanString(body.role, 20) as TeamRole;
      if (rawRole !== 'admin' && rawRole !== 'operator' && rawRole !== 'viewer') {
        return json({ ok: false, error: 'Invalid role selected.' }, 400);
      }
      const ownTeam = this.teamsStore.find((t) => t.ownerAccountKey === caller.accountKey);
      if (!ownTeam) return json({ ok: false, error: 'Team workspace not found.' }, 404);
      const target = ownTeam.members.find((m) => m.id === memberId);
      if (!target) return json({ ok: false, error: 'Team member not found.' }, 404);
      target.role = rawRole;
      ownTeam.updatedAt = new Date().toISOString();
      this.saveTeamsStore();
      return json({ ok: true, workspace: ownTeam });
    }

    const teamDelMatch = path.match(/^\/api\/team\/members\/([^/]+)$/);
    if (method === 'DELETE' && teamDelMatch) {
      const { res, caller } = await requireMember();
      if (res || !caller) return res!;
      const memberId = decodeURIComponent(teamDelMatch[1]).slice(0, 80);
      const ownTeam = this.teamsStore.find((t) => t.ownerAccountKey === caller.accountKey);
      if (!ownTeam) return json({ ok: false, error: 'Team workspace not found.' }, 404);
      ownTeam.members = ownTeam.members.filter((m) => m.id !== memberId);
      ownTeam.updatedAt = new Date().toISOString();
      this.saveTeamsStore();
      return json({ ok: true, workspace: ownTeam });
    }

    // --- CONNECTED DEVICE APPS & WHATSAPP / CHAT SYNC BRIDGE ---
    if (method === 'GET' && path === '/api/chat-bridge/state') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const threads = this.chatBridgeStore.threads
        .filter((t) => t.ownerAccountKey === caller.accountKey)
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
      const tokenRec = this.chatBridgeStore.tokens.find((t) => t.ownerAccountKey === caller.accountKey);
      const consentRec = this.chatBridgeStore.consents.find((c) => c.ownerAccountKey === caller.accountKey);
      return json({
        ok: true,
        threads,
        config: {
          ownerAccountKey: caller.accountKey,
          hasBridgeToken: Boolean(tokenRec),
          bridgeTokenCreatedAt: tokenRec?.createdAt,
          whatsappCloudConfigured: Boolean(
            (this.env.WHATSAPP_ACCESS_TOKEN || '').trim() &&
              (this.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
          ),
          whatsappWebhookPath: '/api/webhooks/whatsapp',
          androidBridgePath: `/api/bridge/incoming/${encodeURIComponent(caller.accountKey)}`,
          consentAccepted: Boolean(
            consentRec?.permissionAcceptedAt && consentRec?.agreementAcceptedAt
          ),
          permissionAcceptedAt: consentRec?.permissionAcceptedAt,
          agreementAcceptedAt: consentRec?.agreementAcceptedAt,
        },
      });
    }

    if (method === 'POST' && path === '/api/chat-bridge/consent') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') {
        return json({ ok: false, error: 'Account is suspended.' }, 403);
      }
      const isConsentTrue = (v: unknown) => v === true || v === 'true' || v === 1;
      if (!isConsentTrue(body.permissionAccepted) || !isConsentTrue(body.agreementAccepted)) {
        return json(
          { ok: false, error: 'Both User Permission and User Agreement checkboxes are required.' },
          400
        );
      }
      const nowIso = new Date().toISOString();
      this.chatBridgeStore.consents = [
        {
          ownerAccountKey: caller.accountKey,
          permissionAcceptedAt: nowIso,
          agreementAcceptedAt: nowIso,
        },
        ...this.chatBridgeStore.consents.filter((c) => c.ownerAccountKey !== caller.accountKey),
      ].slice(0, 500);
      this.saveChatBridgeStore();
      return json({
        ok: true,
        consentAccepted: true,
        permissionAcceptedAt: nowIso,
        agreementAcceptedAt: nowIso,
      });
    }

    if (method === 'POST' && path === '/api/chat-bridge/disconnect') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      this.chatBridgeStore.tokens = this.chatBridgeStore.tokens.filter(
        (t) => t.ownerAccountKey !== caller.accountKey
      );
      this.chatBridgeStore.consents = this.chatBridgeStore.consents.filter(
        (c) => c.ownerAccountKey !== caller.accountKey
      );
      this.saveChatBridgeStore();
      return json({
        ok: true,
        consentAccepted: false,
        hasBridgeToken: false,
      });
    }

    if (method === 'POST' && path === '/api/chat-bridge/token/rotate') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') {
        return json({ ok: false, error: 'Account is suspended.' }, 403);
      }
      const consentRec = this.chatBridgeStore.consents.find(
        (c) => c.ownerAccountKey === caller.accountKey
      );
      if (!consentRec?.permissionAcceptedAt || !consentRec?.agreementAcceptedAt) {
        return json(
          {
            ok: false,
            error:
              'Accept both User Permission and User Agreement checkboxes before generating a webhook token.',
          },
          403
        );
      }
      const rawToken = `cb_${randomHex(24)}`;
      const nowIso = new Date().toISOString();
      const tokenHash = await sha256Hex(rawToken);
      this.chatBridgeStore.tokens = [
        { ownerAccountKey: caller.accountKey, tokenHash, createdAt: nowIso },
        ...this.chatBridgeStore.tokens.filter((t) => t.ownerAccountKey !== caller.accountKey),
      ].slice(0, 500);
      this.saveChatBridgeStore();
      return json({
        ok: true,
        bridgeToken: rawToken,
        createdAt: nowIso,
        androidBridgePath: `/api/bridge/incoming/${encodeURIComponent(caller.accountKey)}`,
      });
    }

    if (method === 'POST' && path === '/api/chat-bridge/threads') {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const consentRec = this.chatBridgeStore.consents.find(
        (c) => c.ownerAccountKey === caller.accountKey
      );
      if (!consentRec?.permissionAcceptedAt || !consentRec?.agreementAcceptedAt) {
        return json(
          {
            ok: false,
            error:
              'Accept both User Permission and User Agreement checkboxes before creating conversations.',
          },
          403
        );
      }
      const { app: appKey, appLabel } = this.normalizeSyncedApp(body.app);
      const contactName = cleanString(body.contactName, 80);
      const contactHandle = cleanString(body.contactHandle, 120);
      const deviceId = cleanString(body.deviceId, 80) || undefined;
      const customAppLabel =
        appKey === 'custom' ? cleanString(body.appLabel, 32, appLabel) : appLabel;
      if (!contactName && !contactHandle) {
        return json({ ok: false, error: 'Enter a contact name or phone number.' }, 400);
      }
      const dev = deviceId
        ? this.store.devices.find((d) => d.id === deviceId && d.ownerAccountKey === caller.accountKey)
        : undefined;
      const handleDigits = contactHandle.replace(/[^\d]/g, '').slice(0, 18);
      let existing = this.chatBridgeStore.threads.find((t) => {
        if (t.ownerAccountKey !== caller.accountKey || t.app !== appKey) return false;
        if (handleDigits.length >= 7 && t.contactHandle.replace(/[^\d]/g, '').slice(0, 18) === handleDigits) {
          return true;
        }
        if (contactHandle && t.contactHandle.toLowerCase() === contactHandle.toLowerCase()) return true;
        return Boolean(contactName) && t.contactName.toLowerCase() === contactName.toLowerCase();
      });
      if (!existing) {
        existing = {
          id: randomUuid(),
          ownerAccountKey: caller.accountKey,
          app: appKey,
          appLabel: customAppLabel,
          contactName: contactName || contactHandle,
          contactHandle,
          deviceId,
          deviceName: dev?.deviceName,
          unreadCount: 0,
          lastMessagePreview: 'Conversation ready',
          lastMessageAt: new Date().toISOString(),
          messages: [],
        };
        this.chatBridgeStore.threads.unshift(existing);
        this.chatBridgeStore.threads = this.chatBridgeStore.threads.slice(0, 400);
        this.saveChatBridgeStore();
      }
      return json({ ok: true, thread: existing });
    }

    const chatReadMatch = path.match(/^\/api\/chat-bridge\/threads\/([^/]+)\/read$/);
    if (method === 'POST' && chatReadMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const id = decodeURIComponent(chatReadMatch[1]).slice(0, 80);
      const thread = this.chatBridgeStore.threads.find(
        (t) => t.id === id && t.ownerAccountKey === caller.accountKey
      );
      if (!thread) return json({ ok: false, error: 'Thread not found.' }, 404);
      thread.unreadCount = 0;
      this.saveChatBridgeStore();
      return json({ ok: true });
    }

    const chatDelMatch = path.match(/^\/api\/chat-bridge\/threads\/([^/]+)$/);
    if (method === 'DELETE' && chatDelMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const id = decodeURIComponent(chatDelMatch[1]).slice(0, 80);
      const before = this.chatBridgeStore.threads.length;
      this.chatBridgeStore.threads = this.chatBridgeStore.threads.filter(
        (t) => !(t.id === id && t.ownerAccountKey === caller.accountKey)
      );
      if (this.chatBridgeStore.threads.length === before) {
        return json({ ok: false, error: 'Thread not found.' }, 404);
      }
      this.saveChatBridgeStore();
      return json({ ok: true });
    }

    const chatSendMatch = path.match(/^\/api\/chat-bridge\/threads\/([^/]+)\/send$/);
    if (method === 'POST' && chatSendMatch) {
      const caller = await this.resolveCallerIdentity(request, body, url);
      if (!caller.ok || !caller.strongAuth) {
        return json({ ok: false, error: 'Verified session required.' }, 401);
      }
      const eff = this.getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') {
        return json({ ok: false, error: 'Account is suspended.' }, 403);
      }
      const id = decodeURIComponent(chatSendMatch[1]).slice(0, 80);
      const text = cleanString(body.text, 2000);
      const requestedChannel = cleanString(body.channel, 32);
      const requestedDeviceId = cleanString(body.deviceId, 80);
      if (!text) return json({ ok: false, error: 'Message text cannot be empty.' }, 400);

      const consentRec = this.chatBridgeStore.consents.find(
        (c) => c.ownerAccountKey === caller.accountKey
      );
      if (!consentRec?.permissionAcceptedAt || !consentRec?.agreementAcceptedAt) {
        return json(
          {
            ok: false,
            error:
              'Accept both User Permission and User Agreement checkboxes before sending messages.',
          },
          403
        );
      }
      const thread = this.chatBridgeStore.threads.find(
        (t) => t.id === id && t.ownerAccountKey === caller.accountKey
      );
      if (!thread) return json({ ok: false, error: 'Conversation thread not found.' }, 404);

      const deepLink = this.buildAppDeepLink(thread.app, thread.contactHandle, text);
      let deliveryChannel: 'device-relay' | 'direct-link' | 'whatsapp-cloud-api' =
        requestedChannel === 'whatsapp-cloud-api' || requestedChannel === 'direct-link'
          ? requestedChannel
          : 'device-relay';
      let status: 'sent' | 'queued-on-device' | 'opened-link' | 'failed' = 'sent';
      let errorDetail: string | undefined;
      let targetDeviceId = requestedDeviceId || thread.deviceId;
      let targetDeviceName = thread.deviceName;

      if (deliveryChannel === 'whatsapp-cloud-api') {
        const waToken = (this.env.WHATSAPP_ACCESS_TOKEN || '').trim();
        const waPhoneId = (this.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
        const recipient = thread.contactHandle.replace(/[^\d]/g, '').slice(0, 18);
        if (!waToken || !waPhoneId) {
          status = 'failed';
          errorDetail = 'WhatsApp Cloud API credentials are not configured on Worker secrets.';
        } else if (recipient.length < 8) {
          status = 'failed';
          errorDetail = 'Add a full phone number with country code (e.g. +923001234567).';
        } else {
          try {
            const apiResp = await fetch(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(waPhoneId)}/messages`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${waToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to: recipient,
                  type: 'text',
                  text: { body: text },
                }),
              }
            );
            if (!apiResp.ok) {
              const errBody = await apiResp.text().catch(() => '');
              status = 'failed';
              errorDetail = `WhatsApp Cloud API returned ${apiResp.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`;
            } else {
              status = 'sent';
            }
          } catch {
            status = 'failed';
            errorDetail = 'Network error contacting Meta WhatsApp Cloud API.';
          }
        }
      } else if (deliveryChannel === 'direct-link') {
        status = 'opened-link';
      } else {
        const ownedDevices = this.store.devices.filter(
          (d) => d.ownerAccountKey === caller.accountKey
        );
        const targetDevice =
          ownedDevices.find((d) => d.id === targetDeviceId) ||
          ownedDevices.find((d) => d.kind === 'Mobile') ||
          ownedDevices[0];
        if (!targetDevice) {
          deliveryChannel = 'direct-link';
          status = 'opened-link';
        } else if (targetDevice.locked) {
          status = 'failed';
          targetDeviceId = targetDevice.id;
          targetDeviceName = targetDevice.deviceName;
          errorDetail = `Device "${targetDevice.deviceName}" has Control Lock ON.`;
        } else {
          targetDeviceId = targetDevice.id;
          targetDeviceName = targetDevice.deviceName;
          const cmd: RemoteCommand = {
            id: randomUuid(),
            type: 'launch-app',
            title: `${thread.appLabel} → ${thread.contactName}: ${text.slice(0, 48)}`,
            payload: deepLink.slice(0, 500),
            status: 'queued',
            createdAt: new Date().toISOString(),
          };
          if (this.pushToDevice(targetDevice.id, { type: 'commands', commands: [cmd] })) {
            cmd.status = 'delivered';
          }
          targetDevice.commands = [cmd, ...targetDevice.commands].slice(0, 25);
          this.saveStore();
          status = cmd.status === 'delivered' ? 'sent' : 'queued-on-device';
        }
      }

      const saved = this.upsertSyncedChatMessage({
        ownerAccountKey: caller.accountKey,
        app: thread.app,
        appLabel: thread.appLabel,
        contactName: thread.contactName,
        contactHandle: thread.contactHandle,
        text,
        direction: 'outbound',
        senderName: caller.displayName,
        deliveryChannel,
        status,
        deviceId: targetDeviceId,
        deviceName: targetDeviceName,
        errorDetail,
        incrementUnread: false,
      });

      return json({
        ok: true,
        thread: saved.thread,
        message: saved.message,
        deepLink,
        errorDetail,
      });
    }

    const bridgeIncomingMatch = path.match(/^\/api\/bridge\/incoming\/([^/]+)$/);
    if (method === 'POST' && bridgeIncomingMatch) {
      const ownerKey = cleanString(decodeURIComponent(bridgeIncomingMatch[1]), 128);
      const headerTok = cleanString(request.headers.get('X-CTRL-Bridge-Token'), 160);
      const bearerTok = this.getBearer(request);
      const queryTok = cleanString(url.searchParams.get('token'), 160);
      const provided = headerTok || bearerTok || queryTok;
      const rec = this.chatBridgeStore.tokens.find((t) => t.ownerAccountKey === ownerKey);
      const providedHash = provided ? await sha256Hex(provided) : '';
      if (!rec || !providedHash || !safeEqualHex(providedHash, rec.tokenHash)) {
        return json({ ok: false, error: 'Invalid or missing CTRL Bridge Token.' }, 401);
      }

      const { app: appKey, appLabel } = this.normalizeSyncedApp(body.app || body.packageName);
      const contactName = cleanString(body.sender || body.title || body.contactName, 80);
      const contactHandle = cleanString(body.contact || body.phone || body.handle, 120);
      const text = cleanString(body.text || body.message || body.body, 2000);
      const deviceName = cleanString(body.deviceName, 64, 'Android Notification Bridge');
      if (!text) return json({ ok: false, error: 'Notification text is required.' }, 400);

      const saved = this.upsertSyncedChatMessage({
        ownerAccountKey: ownerKey,
        app: appKey,
        appLabel,
        contactName: contactName || contactHandle || `${appLabel} Alert`,
        contactHandle,
        text,
        direction: 'inbound',
        senderName: contactName || appLabel,
        deliveryChannel: 'notification-sync',
        status: 'received',
        deviceName,
        incrementUnread: true,
      });
      return json({ ok: true, threadId: saved.thread.id, messageId: saved.message.id });
    }

    if (method === 'GET' && path === '/api/webhooks/whatsapp') {
      const mode = cleanString(url.searchParams.get('hub.mode'), 32);
      const verifyTok = cleanString(url.searchParams.get('hub.verify_token'), 160);
      const challenge = cleanString(url.searchParams.get('hub.challenge'), 200);
      const expected = (this.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
      if (
        mode === 'subscribe' &&
        expected &&
        verifyTok &&
        safeEqualHex(await sha256Hex(verifyTok), await sha256Hex(expected))
      ) {
        return new Response(challenge, {
          status: 200,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
      return new Response('Verification failed', { status: 403 });
    }

    if (method === 'POST' && path === '/api/webhooks/whatsapp') {
      const appSecret = (this.env.WHATSAPP_APP_SECRET || '').trim();
      if (appSecret) {
        const sigHeader = cleanString(request.headers.get('X-Hub-Signature-256'), 128);
        if (!sigHeader.startsWith('sha256=')) {
          return json({ ok: false, error: 'Missing webhook signature.' }, 401);
        }
        const computed = `sha256=${await hmacSignHex(appSecret, JSON.stringify(body || {}))}`;
        if (!safeEqualHex(await sha256Hex(sigHeader), await sha256Hex(computed))) {
          return json({ ok: false, error: 'Invalid webhook signature.' }, 401);
        }
      }

      const entries = Array.isArray(body.entry) ? body.entry : [];
      const configuredOwner = cleanString(this.env.WHATSAPP_OWNER_ACCOUNT_KEY, 128);
      for (const entry of entries) {
        const changes = Array.isArray((entry as { changes?: unknown[] })?.changes)
          ? (entry as { changes: Array<{ value?: Record<string, unknown> }> }).changes
          : [];
        for (const change of changes) {
          const value = change?.value || {};
          const contacts = Array.isArray(value.contacts)
            ? (value.contacts as Array<{ wa_id?: string; profile?: { name?: string } }>)
            : [];
          const messages = Array.isArray(value.messages)
            ? (value.messages as Array<{
                from?: string;
                type?: string;
                text?: { body?: string };
                button?: { text?: string };
              }>)
            : [];
          for (const msg of messages) {
            const fromDigits = String(msg?.from || '').replace(/[^\d]/g, '').slice(0, 18);
            const textBody = cleanString(
              msg?.text?.body || msg?.button?.text || `[${cleanString(msg?.type, 24, 'media')}]`,
              2000
            );
            if (!fromDigits || !textBody) continue;
            const matchedContact = contacts.find(
              (c) => String(c?.wa_id || '').replace(/[^\d]/g, '').slice(0, 18) === fromDigits
            );
            const profileName = cleanString(matchedContact?.profile?.name, 80, `+${fromDigits}`);
            const matchedThread = this.chatBridgeStore.threads.find(
              (t) =>
                t.app === 'whatsapp' &&
                t.contactHandle.replace(/[^\d]/g, '').slice(0, 18) === fromDigits
            );
            const ownerKey =
              matchedThread?.ownerAccountKey ||
              configuredOwner ||
              this.chatBridgeStore.tokens[0]?.ownerAccountKey ||
              '';
            if (!ownerKey) continue;
            this.upsertSyncedChatMessage({
              ownerAccountKey: ownerKey,
              app: 'whatsapp',
              appLabel: 'WhatsApp',
              contactName: profileName,
              contactHandle: `+${fromDigits}`,
              text: textBody,
              direction: 'inbound',
              senderName: profileName,
              deliveryChannel: 'whatsapp-cloud-api',
              status: 'received',
              deviceName: 'WhatsApp Cloud API',
              incrementUnread: true,
            });
          }
        }
      }
      return json({ ok: true });
    }

    return json({ ok: false, error: 'API route not found.' }, 404);
  }
}

function applySecurityHeaders(response: Response, request: Request): Response {
  if (response.status === 101) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  const url = new URL(request.url);
  if (url.protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  const contentType = (headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    headers.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://www.googleapis.com https://accounts.google.com https://*.firebaseapp.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https: wss: ws:; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com https://*.firebaseapp.com; frame-ancestors 'none'"
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const SEO_ORIGIN = 'https://ctrl.uq277393.workers.dev';
const SEO_OG_IMAGE = `${SEO_ORIGIN}/og-card.jpg`;
const SEO_LASTMOD = '2026-12-29';

interface SeoRouteMeta {
  path: string;
  title: string;
  description: string;
  heading: string;
  bodyHtml: string;
  changefreq: 'weekly' | 'monthly';
  priority: string;
}

const SEO_ROUTES: Record<string, SeoRouteMeta> = {
  '/': {
    path: '/',
    title: 'CTRL - Unified Workspace & Command Center | Projects, Accounts, Automation in One Place',
    description:
      'Tired of juggling separate apps? CTRL solves project tracking, safe account & 2FA storage, laptop/mobile control, automation, and monitoring in one app.',
    heading: 'CTRL - Unified Workspace & Command Center',
    bodyHtml:
      '<p>CTRL is an all-in-one SaaS workspace designed so individuals, builders, and technical teams can manage daily operations from one unified dashboard. After creating an account, you unlock a private personal command center where Projects, Accounts &amp; Email, Mobile &amp; Systems, Automation, Security, Monitoring, and CTRL Mind work together seamlessly in real time without switching across disconnected browser tools, spreadsheets, or scattered utilities.</p>' +
      '<h2>Projects</h2>' +
      '<p>Organize product roadmaps, engineering milestones, daily deliverables, and Markdown documentation in one structured workspace. Track priorities, update task statuses in real time, attach notes, and review overall project progress quickly across desktop and mobile screens.</p>' +
      '<h2>Accounts &amp; Email</h2>' +
      '<p>Sign in with Gmail or email and password, switch between multiple saved accounts on a single device, and edit your display name, profile photo, password, or verified email anytime from the Account Info menu with isolated per-account storage.</p>' +
      '<h2>Mobile &amp; Systems</h2>' +
      '<p>Automatically adapt between desktop mode and mobile mode, pair your own laptop and smartphone using explicit confirmation popups and a time-limited 6-digit PIN, or administer authorized Linux servers through the interactive Web-SSH console with instant lock and disconnect controls.</p>' +
      '<h2>Automation</h2>' +
      '<p>Build reliable event-driven webhook workflows, configure HTTPS API requests with custom headers and structured JSON payloads, schedule recurring jobs, probe service endpoints, and trigger IoT MQTT topic commands directly from your browser without managing external cron servers.</p>' +
      '<h2>Security</h2>' +
      '<p>Safeguard sensitive credentials inside a browser-local AES-256-GCM encrypted vault, generate TOTP two-factor authentication codes, and enforce an App Security PIN lock screen whenever you or anyone else re-opens your CTRL session on desktop or mobile.</p>' +
      '<h2>Monitoring</h2>' +
      '<p>Inspect live webhook run logs, HTTPS endpoint health checks, MQTT IoT telemetry feeds, and paired device activity history in real time, and export a complete JSON backup archive of your personal workspace configuration whenever you need one.</p>' +
      '<h2>CTRL Mind</h2>' +
      '<p>CTRL Mind acts as your structured thinking and planning layer inside the command center. Capture ideas, connect operational context across active projects, remote systems, and scheduled automations, and keep workspace notes and priorities aligned so every decision turns into clear execution from one place.</p>' +
      '<h2>Frequently Asked Questions</h2>' +
      '<h3>What is CTRL?</h3>' +
      '<p>CTRL is a unified browser-based SaaS workspace and command center built for makers, engineers, and modern teams. Once you sign in, you get a personal dashboard combining Projects, Accounts &amp; Email, Mobile &amp; Systems, Automation, Security, Monitoring, and CTRL Mind in one place without installing extra desktop software or maintaining separate tools.</p>' +
      '<h3>Is CTRL free?</h3>' +
      '<p>Yes, CTRL is free to sign up and use directly in any modern desktop or mobile web browser with no external software installers required, fast workspace switching, built-in client-side vault encryption, and full ownership over your personal workspace data and JSON backups.</p>' +
      '<h3>How to create account in CTRL?</h3>' +
      '<p>In the sign-in panel on the CTRL landing page, select Create Account, enter your display name, Gmail or email address, and a strong password, tick both User Permission and User Agreement checkboxes, and click Create Account—or sign in instantly with official Google Sign-In in seconds.</p>',
    changefreq: 'weekly',
    priority: '1.0',
  },
  '/about': {
    path: '/about',
    title: 'About Ctrl - Control Panel & Platform Overview',
    description:
      'Explore how CTRL solves scattered workflows by uniting encrypted account storage, device control, IoT, Web-SSH, and automation in one browser app.',
    heading: 'About Ctrl - Control Panel',
    bodyHtml:
      '<p>Ctrl is an independent developer productivity and operations web application operated by Zohaib Qureshi (qzohaib489@gmail.com). It brings task planning, project milestones, Web-SSH server administration, MQTT telemetry, and webhook scheduling into one secure workspace.</p>' +
      '<p>Every paired device, server endpoint, and webhook belongs strictly to the signed-in owner account and requires explicit confirmation and PIN verification.</p>',
    changefreq: 'monthly',
    priority: '0.8',
  },
  '/privacy': {
    path: '/privacy',
    title: 'Privacy Policy | Ctrl - Control Panel',
    description:
      'Concerned about account and device privacy? Learn how CTRL isolates data per user with AES-256-GCM vault encryption and PIN-verified device consent.',
    heading: 'Privacy Policy - Ctrl Control Panel',
    bodyHtml:
      '<p>When you sign in via Firebase Authentication (Google Sign-In or Email &amp; Password), Ctrl receives your basic account identifier and email solely to authenticate your workspace and isolate your data from other accounts.</p>' +
      '<p>Sensitive vault entries use browser-local AES-256-GCM encryption. Ctrl does not sell personal information or serve third-party ad trackers. Contact qzohaib489@gmail.com for data deletion requests.</p>',
    changefreq: 'monthly',
    priority: '0.7',
  },
  '/iot-control': {
    path: '/iot-control',
    title: 'Control IoT Devices Online - CTRL',
    description:
      'Want to monitor sensors and control IoT devices online without messy tools? Connect MQTT brokers in CTRL for live telemetry and one-click commands.',
    heading: 'Control IoT Devices Online With CTRL',
    bodyHtml:
      '<p>CTRL lets developers, makers, and technical operators monitor and control IoT devices online from a single browser-based workspace. Instead of switching between separate mobile apps, serial monitors, and command-line tools, you can connect your MQTT brokers and authorized endpoints directly inside the CTRL dashboard and manage them securely across desktop and mobile mode.</p>' +
      '<h2>How IoT Control Works in CTRL</h2>' +
      '<ul>' +
      '<li><strong>Configure Your Broker Endpoint:</strong> Open the Integrations and IoT section inside your CTRL workspace to register an authorized MQTT broker over secure WebSockets or HTTPS API endpoints that you own.</li>' +
      '<li><strong>Subscribe to Live Telemetry Topics:</strong> Add sensor topics such as temperature, humidity, voltage, relay state, or device heartbeat channels. Incoming JSON payloads appear cleanly inside your dashboard in real time so you can inspect status changes instantly.</li>' +
      '<li><strong>Send Authorized Control Commands:</strong> Publish validated messages back to target device topics to toggle switches, adjust thresholds, trigger status refreshes, or run scheduled maintenance checks without installing extra desktop executables.</li>' +
      '<li><strong>Monitor Health and Alerts:</strong> Combine IoT telemetry checks with scheduled HTTPS probes and activity logs so offline sensors or unexpected readings are easy to spot and review.</li>' +
      '</ul>' +
      '<h2>Security and Owner Verification</h2>' +
      '<p>Every broker configuration and telemetry stream belongs strictly to your authenticated owner account in CTRL. Sensitive credentials stay protected inside the browser-local AES-256-GCM encrypted vault, and access remains isolated behind Firebase Authentication and your optional App Security PIN. You can disconnect an endpoint, pause telemetry subscriptions, or export a JSON backup of your workspace configuration at any time.</p>' +
      '<h2>Built for Desktop and Mobile Mode</h2>' +
      '<p>Because CTRL runs as a responsive Progressive Web App, the same IoT control console works smoothly on a laptop screen in your lab and on your phone while you are away from your desk. Open the workspace anytime to review live states and keep connected hardware running reliably.</p>',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/automation-webhooks': {
    path: '/automation-webhooks',
    title: 'Automation Webhooks Setup - CTRL',
    description:
      'Tired of repeating manual tasks or running cron servers? Automate HTTPS webhooks, custom JSON payloads, and scheduled jobs directly inside CTRL.',
    heading: 'Automation Webhooks Setup in CTRL',
    bodyHtml:
      '<p>Automation webhooks turn repetitive manual tasks into reliable, event-driven workflows. Inside CTRL, you can configure, test, schedule, and inspect authenticated HTTPS webhooks directly from your browser without setting up a separate automation server or maintaining scattered cron scripts for every service integration.</p>' +
      '<h2>How to Set Up Automation Webhooks in CTRL</h2>' +
      '<ul>' +
      '<li><strong>Create a Webhook Rule:</strong> Navigate to the Automation and Webhooks panel inside your CTRL workspace and add a new workflow with a clear name, target HTTPS endpoint URL, and HTTP method such as POST, PUT, or GET.</li>' +
      '<li><strong>Attach Headers and JSON Payload:</strong> Add custom request headers, bearer tokens, or secret signatures alongside a structured JSON body. CTRL validates payloads cleanly before dispatching requests so connected services receive consistent data every time.</li>' +
      '<li><strong>Choose Manual, Scheduled, or Event Triggers:</strong> Trigger a webhook instantly with one click for testing, assign a recurring schedule for routine jobs such as daily backups and health checks, or pair it with project tasks and IoT telemetry updates.</li>' +
      '<li><strong>Review Execution Logs and Responses:</strong> Every webhook run records timestamps, HTTP status codes, and response summaries inside your monitoring view, making it simple to debug failed requests or confirm successful delivery.</li>' +
      '</ul>' +
      '<h2>Safe Defaults and Account Isolation</h2>' +
      '<p>CTRL enforces owner-only access on every configured webhook. API keys and secret notes stay protected with client-side AES-256-GCM encryption inside your browser vault, and each account keeps its own isolated workspace state. Whenever you want to move or archive your automation rules, you can export a complete JSON backup directly from the dashboard.</p>' +
      '<h2>Works Across Every Device</h2>' +
      '<p>Manage your automation workflows from a desktop workstation or pause, inspect, and trigger jobs quickly from your mobile browser using the exact same unified CTRL interface. With clear execution logs and instant editing, keeping integrations healthy stays effortless day after day.</p>',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/remote-device-control': {
    path: '/remote-device-control',
    title: 'Remote Device Control From One Dashboard - CTRL',
    description:
      'Need to control your laptop from your phone or assist a team device safely? Pair devices inside CTRL with popup approval, 6-digit PIN, and instant lock.',
    heading: 'Remote Device Control From One Dashboard',
    bodyHtml:
      '<p>Managing multiple personal devices or helping a colleague troubleshoot a workstation should not require messy link sharing or risky background software. CTRL brings device control and companion management into one browser dashboard with automatic Desktop Mode and Mobile Mode, explicit confirmation popups, and a time-limited 6-digit verification PIN.</p>' +
      '<h2>Control Your Own Laptop &amp; Mobile—or Consented Devices Safely</h2>' +
      '<ul>' +
      '<li><strong>Automatic Desktop Mode &amp; Mobile Mode:</strong> Open CTRL on a laptop or desktop for full multi-panel administration, or open the same account on your smartphone for clean touch-friendly Mobile Mode without losing any controls.</li>' +
      '<li><strong>Direct Request Without Link Sharing:</strong> From your signed-in admin dashboard, select a registered device and send a pairing request directly inside CTRL—no external invite link or third-party executable installer is needed.</li>' +
      '<li><strong>Mandatory Confirmation Popup &amp; 6-Digit PIN:</strong> Whether you are linking your own laptop to your phone or assisting an authorized teammate, the target device shows a clear confirmation popup that must be accepted manually alongside a 6-digit PIN before any session becomes active.</li>' +
      '<li><strong>Instant Lock &amp; Disconnect Anytime:</strong> Both the controller dashboard and the connected device keep visible Lock and Disconnect buttons on screen so either side can end the session in one click.</li>' +
      '</ul>' +
      '<h2>Strictly Owner-Authorized and Transparent</h2>' +
      '<p>CTRL is built exclusively for your own devices and systems where the device owner grants explicit approval. Every action belongs to your authenticated account under Firebase security rules, protected by your App Security PIN and client-side vault encryption.</p>',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/save-accounts-safely': {
    path: '/save-accounts-safely',
    title: 'Where to Save Accounts, Passwords & 2FA Safely - CTRL',
    description:
      'Wondering where to save accounts, Gmail logins, passwords, and 2FA codes safely? Store them inside CTRL with AES-256-GCM encryption and App PIN lock.',
    heading: 'Where to Save Accounts, Passwords & 2FA Safely',
    bodyHtml:
      '<p>Many people wonder where to save their online accounts, emails, passwords, and recovery keys safely without relying on plain text notes or insecure spreadsheets. CTRL combines multi-account login management with a client-side AES-256-GCM Security Vault and built-in TOTP authenticator so your credentials stay encrypted inside your browser.</p>' +
      '<h2>How CTRL Protects Your Saved Accounts &amp; Credentials</h2>' +
      '<ul>' +
      '<li><strong>Browser-Local AES-256-GCM Encryption:</strong> Every password, API key, recovery phrase, or private account note stored in CTRL Security Hub is encrypted inside your browser using WebCrypto AES-256-GCM before optional sync.</li>' +
      '<li><strong>Built-In 2FA TOTP Authenticator:</strong> Keep time-based one-time verification codes (TOTP) alongside your saved account entries so you can manage two-factor logins cleanly from desktop or mobile.</li>' +
      '<li><strong>Multi-Account Switcher on One Device:</strong> Save multiple CTRL profiles on the same device with isolated local workspaces—switch between work, personal, and project accounts in seconds without leaking passwords in browser storage.</li>' +
      '<li><strong>App Security PIN &amp; Editable Account Info:</strong> Protect your entire dashboard with an App Security PIN lock screen on entry, and update your display name, photo, email, or password anytime from the Account Info menu.</li>' +
      '</ul>' +
      '<h2>Full Backup Ownership</h2>' +
      '<p>Unlike closed password silos, CTRL lets you export a structured JSON backup of your workspace anytime from Monitoring &amp; Data. Your accounts remain isolated per user ID and accessible across both desktop and mobile browsers.</p>',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/web-ssh-server-monitoring': {
    path: '/web-ssh-server-monitoring',
    title: 'Web-SSH Server Control & Live Monitoring - CTRL',
    description:
      'Managing Linux servers and APIs across too many tabs? Open browser Web-SSH, run HTTPS uptime checks, and inspect live system logs inside CTRL.',
    heading: 'Web-SSH Server Control & Live Monitoring',
    bodyHtml:
      '<p>Checking production APIs, restarting an authorized Linux service, and inspecting webhook logs should not require five separate terminal windows and monitoring tabs. CTRL puts an interactive Web-SSH operations console alongside live API probes, uptime metrics, and activity logs in a single command center.</p>' +
      '<h2>What You Can Do From Web-SSH &amp; Monitoring</h2>' +
      '<ul>' +
      '<li><strong>Browser Web-SSH Operations Console:</strong> Connect directly to Linux hosts and servers that you own or administer without installing separate desktop SSH clients, keeping command workflows accessible from any authorized browser.</li>' +
      '<li><strong>Live HTTPS API Health Probes:</strong> Monitor REST endpoints, check HTTP status codes and response latency, and spot service interruptions immediately inside the Monitoring &amp; Systems view.</li>' +
      '<li><strong>Unified Activity &amp; Webhook Logs:</strong> Track every scheduled webhook execution, IoT telemetry heartbeat, and device companion event with clear timestamps so debugging takes seconds.</li>' +
      '<li><strong>Instant JSON Workspace Backups:</strong> Export your server configs, automation rules, and monitoring settings as a clean JSON backup archive anytime.</li>' +
      '</ul>' +
      '<h2>Authorized Access Only</h2>' +
      '<p>All server profiles and monitoring probes stay strictly scoped to your authenticated CTRL account. Access requires Firebase sign-in and optional App Security PIN verification on your device.</p>',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/projects-ctrl-mind': {
    path: '/projects-ctrl-mind',
    title: 'Project Management & CTRL Mind Workspace - CTRL',
    description:
      'Struggling to connect project plans with daily work? Organize milestones, tasks, Markdown notes, and CTRL Mind planning inside one workspace.',
    heading: 'Project Management & CTRL Mind Workspace',
    bodyHtml:
      '<p>Great engineering work connects planning directly to execution. Inside CTRL, your Projects board and CTRL Mind workspace sit right beside your automations, servers, and device tools—so ideas, milestones, daily tasks, and technical notes turn smoothly into finished work.</p>' +
      '<h2>How Projects &amp; CTRL Mind Work Together</h2>' +
      '<ul>' +
      '<li><strong>Structured Projects &amp; Milestones:</strong> Break builds into clear phases, assign task priorities, track completion progress, and keep deliverables organized without bloated enterprise project software.</li>' +
      '<li><strong>CTRL Mind Planning Layer:</strong> Capture operational thoughts, architecture plans, and workflow checklists inside CTRL Mind so context stays linked to the actual systems and automations you run.</li>' +
      '<li><strong>Fast Markdown Workspace Notes:</strong> Write formatted commands, runbooks, and launch checklists cleanly, ready whenever you switch between Desktop Mode and Mobile Mode.</li>' +
      '<li><strong>Isolated Per-Account Workspace:</strong> Every project, note, and plan stays private to your signed-in account with quick switching across multiple workspaces saved on your device.</li>' +
      '</ul>' +
      '<h2>Designed for Speed and Clarity</h2>' +
      '<p>Whether you are a solo builder tracking a launch or a technical operator coordinating infrastructure tasks, CTRL keeps projects, thinking, and tools inside one calm dark command center.</p>',
    changefreq: 'weekly',
    priority: '0.9',
  },
  '/terms': {
    path: '/terms',
    title: 'Terms of Service | Ctrl - Control Panel',
    description:
      'Read CTRL Terms of Service covering owner-authorized device control, server operations, encrypted backups, and safe multi-account workspace usage.',
    heading: 'Terms of Service - Ctrl Control Panel',
    bodyHtml:
      '<p>Ctrl may only be used on devices, servers, MQTT brokers, and webhooks that you own or have explicit written authorization to administer. Unauthorized monitoring, phishing, or credential misuse is strictly prohibited.</p>' +
      '<p>You may export a JSON backup of your workspace data at any time. Publisher contact: qzohaib489@gmail.com.</p>',
    changefreq: 'monthly',
    priority: '0.7',
  },
};

function normalizeSeoPath(pathname: string): string {
  const cleaned = (pathname || '/').replace(/\/+$/, '');
  return cleaned ? cleaned.toLowerCase() : '/';
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getSeoMetaForPath(pathname: string): SeoRouteMeta {
  const norm = normalizeSeoPath(pathname);
  const matched = SEO_ROUTES[norm];
  if (matched) return matched;
  return {
    path: norm,
    title: 'Ctrl - Control Panel',
    description:
      'Ctrl Control Panel is a browser-based developer workspace for projects, authorized server operations, IoT telemetry, and automation.',
    heading: 'Ctrl - Control Panel',
    bodyHtml:
      '<p>Open Ctrl Control Panel to organize projects, manage authorized servers, monitor IoT telemetry, and run automated workflows securely from your browser.</p>',
    changefreq: 'monthly',
    priority: '0.5',
  };
}

function buildRobotsTxt(): string {
  return [
    'User-agent: *',
    'Allow: /',
    `Sitemap: ${SEO_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n');
}

function buildSitemapXml(): string {
  const urls = Object.values(SEO_ROUTES)
    .map(
      (route) =>
        `  <url>\n` +
        `    <loc>${SEO_ORIGIN}${route.path}</loc>\n` +
        `    <lastmod>${SEO_LASTMOD}</lastmod>\n` +
        `    <changefreq>${route.changefreq}</changefreq>\n` +
        `    <priority>${route.priority}</priority>\n` +
        `  </url>`
    )
    .join('\n');
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urls}\n` +
    `</urlset>\n`
  );
}

function buildCrawlableRootHtml(meta: SeoRouteMeta): string {
  const heading = escapeHtmlAttr(meta.heading);
  const breadcrumbHtml =
    meta.path === '/'
      ? ''
      : `<nav aria-label="Breadcrumb" style="font-size:13px;color:#94a3b8;margin:0 0 10px 0;">` +
        `<a href="/" style="color:#00E5FF;text-decoration:none;">Home</a>` +
        ` <span aria-hidden="true">/</span> ` +
        `<span>${heading}</span>` +
        `</nav>`;
  return (
    `<div id="root">` +
    `<main style="max-width:820px;margin:48px auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;line-height:1.65;">` +
    `${breadcrumbHtml}` +
    `<h1 style="font-size:30px;font-weight:700;color:#ffffff;margin:0 0 14px 0;">${heading}</h1>` +
    `${meta.bodyHtml}` +
    `<nav aria-label="Primary pages" style="display:flex;flex-wrap:wrap;gap:14px;font-size:14px;margin-top:20px;">` +
    `<a href="/" style="color:#00E5FF;">Home</a>` +
    `<a href="/remote-device-control" style="color:#00E5FF;">Device &amp; Companion Control</a>` +
    `<a href="/save-accounts-safely" style="color:#00E5FF;">Save Accounts Safely</a>` +
    `<a href="/iot-control" style="color:#00E5FF;">IoT Control</a>` +
    `<a href="/automation-webhooks" style="color:#00E5FF;">Automation Webhooks</a>` +
    `<a href="/web-ssh-server-monitoring" style="color:#00E5FF;">Web-SSH &amp; Monitoring</a>` +
    `<a href="/projects-ctrl-mind" style="color:#00E5FF;">Projects &amp; CTRL Mind</a>` +
    `<a href="/about" style="color:#00E5FF;">About</a>` +
    `<a href="/privacy" style="color:#00E5FF;">Privacy Policy</a>` +
    `<a href="/terms" style="color:#00E5FF;">Terms of Service</a>` +
    `</nav>` +
    `</main>` +
    `</div>`
  );
}

function buildJsonLdForMeta(meta: SeoRouteMeta, canonicalUrl: string): string {
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement:
      meta.path === '/'
        ? [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: `${SEO_ORIGIN}/`,
            },
          ]
        : [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: `${SEO_ORIGIN}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: meta.heading,
              item: canonicalUrl,
            },
          ],
  };

  if (meta.path === '/') {
    const schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: 'CTRL',
          alternateName: 'CTRL - Unified Workspace & Command Center',
          url: canonicalUrl,
          applicationCategory: 'DeveloperApplication',
          operatingSystem: 'Web',
          description: meta.description,
          publisher: {
            '@type': 'Organization',
            name: 'CTRL Platform',
            email: 'qzohaib489@gmail.com',
          },
          featureList: [
            'Projects & Task Milestones',
            'Accounts & Email Management',
            'Mobile & Systems Pairing + Web-SSH',
            'Automation Webhooks & MQTT IoT Control',
            'Security AES-256-GCM Vault & PIN Lock',
            'Monitoring Logs & JSON Backups',
            'CTRL Mind Operational Workspace',
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'What is CTRL?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'CTRL is a unified browser-based SaaS workspace and command center. Once you sign in, you get a personal dashboard combining Projects, Accounts & Email, Mobile & Systems, Automation, Security, Monitoring, and CTRL Mind in one place.',
              },
            },
            {
              '@type': 'Question',
              name: 'Is CTRL free?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yes, CTRL is free to sign up and use directly in any modern desktop or mobile web browser with no external software installers required.',
              },
            },
            {
              '@type': 'Question',
              name: 'How to create account in CTRL?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'In the sign-in panel on the CTRL landing page, select Create Account, enter your display name, email address, and password, tick both permission and agreement checkboxes, and click Create Account—or sign in instantly with Google.',
              },
            },
          ],
        },
        breadcrumb,
      ],
    };
    return JSON.stringify(schema).replace(/</g, '\\u003c');
  }

  const isLegalOrInfo =
    meta.path === '/about' || meta.path === '/privacy' || meta.path === '/terms';
  const pageSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': isLegalOrInfo ? 'WebPage' : 'TechArticle',
        headline: meta.heading,
        name: meta.title,
        description: meta.description,
        url: canonicalUrl,
        dateModified: SEO_LASTMOD,
        image: SEO_OG_IMAGE,
        author: {
          '@type': 'Organization',
          name: 'CTRL Platform',
        },
        publisher: {
          '@type': 'Organization',
          name: 'CTRL Platform',
          email: 'qzohaib489@gmail.com',
        },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonicalUrl,
        },
      },
      breadcrumb,
    ],
  };
  return JSON.stringify(pageSchema).replace(/</g, '\\u003c');
}

function getRobotsDirectiveForPath(pathname: string): string {
  const norm = normalizeSeoPath(pathname);
  return norm in SEO_ROUTES ? 'index, follow' : 'noindex, follow';
}

function injectSeoIntoHtml(html: string, pathname: string): string {
  const meta = getSeoMetaForPath(pathname);
  const canonicalUrl = `${SEO_ORIGIN}${meta.path === '/' ? '/' : meta.path}`;
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeCanonical = escapeHtmlAttr(canonicalUrl);
  const safeOgImage = escapeHtmlAttr(SEO_OG_IMAGE);
  const robotsDirective = getRobotsDirectiveForPath(pathname);
  const jsonLd = buildJsonLdForMeta(meta, canonicalUrl);

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name=["']robots["'][^>]*>/gi, '')
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<meta\s+property=["']og:(?:title|description|image|url|type|site_name)["'][^>]*>/gi, '')
    .replace(/<meta\s+name=["']twitter:(?:card|title|description|image)["'][^>]*>/gi, '')
    .replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

  const seoHeadTags = [
    `<title>${safeTitle}</title>`,
    `<meta name="robots" content="${robotsDirective}" />`,
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeCanonical}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="CTRL - Unified Workspace &amp; Command Center" />`,
    `<meta property="og:url" content="${safeCanonical}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeOgImage}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeOgImage}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
  ].join('\n    ');

  out = out.replace(/<\/head>/i, `    ${seoHeadTags}\n  </head>`);
  out = out.replace(
    /<div\s+id=["']root["']>[\s\S]*?<\/div>/i,
    buildCrawlableRootHtml(meta)
  );
  return out;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const normPath = normalizeSeoPath(url.pathname);

    if (normPath === '/robots.txt') {
      return applySecurityHeaders(
        new Response(buildRobotsTxt(), {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        }),
        request
      );
    }

    if (normPath === '/sitemap.xml') {
      return applySecurityHeaders(
        new Response(buildSitemapXml(), {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        }),
        request
      );
    }

    const isApiOrWs = url.pathname.startsWith('/api/') || url.pathname === '/ws';

    if (isApiOrWs) {
      const backend = (env.BACKEND_URL || '').trim().replace(/\/+$/, '');
      if (backend) {
        try {
          const targetUrl = `${backend}${url.pathname}${url.search}`;
          const proxied = new Request(targetUrl, request);
          const upstreamResp = await fetch(proxied);
          return applySecurityHeaders(upstreamResp, request);
        } catch {
          return applySecurityHeaders(
            jsonResponse(
              { ok: false, error: 'Configured upstream BACKEND_URL could not be reached.' },
              502,
              corsHeaders(request, env)
            ),
            request
          );
        }
      }
      const id = env.CTRL_STATE.idFromName('ctrl-primary');
      const stub = env.CTRL_STATE.get(id);
      const stubResp = await stub.fetch(request);
      return applySecurityHeaders(stubResp, request);
    }

    if (env.ASSETS) {
      const assetResp = await env.ASSETS.fetch(request);
      const ct = (assetResp.headers.get('Content-Type') || '').toLowerCase();
      if (
        (request.method === 'GET' || request.method === 'HEAD') &&
        ct.includes('text/html')
      ) {
        const html = await assetResp.text();
        const seoHtml = injectSeoIntoHtml(html, url.pathname);
        const headers = new Headers(assetResp.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        headers.set('X-Robots-Tag', getRobotsDirectiveForPath(url.pathname));
        headers.delete('Content-Length');
        return applySecurityHeaders(
          new Response(request.method === 'HEAD' ? null : seoHtml, {
            status: assetResp.status,
            statusText: assetResp.statusText,
            headers,
          }),
          request
        );
      }
      return applySecurityHeaders(assetResp, request);
    }

    return applySecurityHeaders(new Response('Not Found', { status: 404 }), request);
  },
};

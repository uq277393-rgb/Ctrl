import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { Client as SshClient, type ClientChannel } from 'ssh2';
import mqtt, { type MqttClient } from 'mqtt';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ADMIN_EMAIL = 'qzohaib489@gmail.com';

// Load Firebase projectId for ID token verification (no IAM required)
function loadFirebaseProjectId(): string {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured.');
  }
  return parsed.projectId;
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const firebaseAdminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: FIREBASE_PROJECT_ID });
const firebaseAdminAuth = getAuth(firebaseAdminApp);

// Data directory confinement
const DATA_DIR = path.resolve(process.cwd(), '.ctrl-data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const MIND_PATH = path.resolve(DATA_DIR, 'mind.json');
const ACCOUNTS_PATH = path.resolve(DATA_DIR, 'accounts.json');
const MAIL_PATH = path.resolve(DATA_DIR, 'mail.json');
const SCHEDULES_PATH = path.resolve(DATA_DIR, 'schedules.json');
const HOOKS_PATH = path.resolve(DATA_DIR, 'webhooks.json');
const MEMBERSHIP_PATH = path.resolve(DATA_DIR, 'memberships.json');
const TEAMS_PATH = path.resolve(DATA_DIR, 'teams.json');
const CHAT_BRIDGE_PATH = path.resolve(DATA_DIR, 'chat-bridge.json');
if (
  !STORE_PATH.startsWith(DATA_DIR + path.sep) ||
  !MIND_PATH.startsWith(DATA_DIR + path.sep) ||
  !ACCOUNTS_PATH.startsWith(DATA_DIR + path.sep) ||
  !MAIL_PATH.startsWith(DATA_DIR + path.sep) ||
  !SCHEDULES_PATH.startsWith(DATA_DIR + path.sep) ||
  !HOOKS_PATH.startsWith(DATA_DIR + path.sep) ||
  !MEMBERSHIP_PATH.startsWith(DATA_DIR + path.sep) ||
  !TEAMS_PATH.startsWith(DATA_DIR + path.sep) ||
  !CHAT_BRIDGE_PATH.startsWith(DATA_DIR + path.sep)
) {
  throw new Error('Invalid storage path configuration.');
}

const OPERATOR_HMAC_SECRET =
  (process.env.CTRL_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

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
  if (
    typeof rawId === 'string' &&
    rawId in MEMBERSHIP_PLAN_CATALOG
  ) {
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

function ensureStoreDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  ensureStoreDir();
  const candidates = [filePath, `${filePath}.bak`];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const raw = fs.readFileSync(candidate, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      // Try backup if primary failed
    }
  }
  return fallback;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureStoreDir();
  const serialized = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, serialized, 'utf8');
  if (fs.existsSync(filePath)) {
    try {
      fs.copyFileSync(filePath, `${filePath}.bak`);
    } catch {
      // Best-effort backup copy
    }
  }
  fs.renameSync(tmpPath, filePath);
}

function readStore(): StoreData {
  const parsed = readJsonSafe<Partial<StoreData>>(STORE_PATH, {});
  return {
    invites: Array.isArray(parsed.invites) ? parsed.invites : [],
    devices: Array.isArray(parsed.devices) ? parsed.devices : [],
    connectRequests: Array.isArray(parsed.connectRequests) ? parsed.connectRequests : [],
  };
}

function writeStore(data: StoreData): void {
  writeJsonAtomic(STORE_PATH, data);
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

function readMembershipStore(): MembershipStoreData {
  const parsed = readJsonSafe<Partial<MembershipStoreData>>(MEMBERSHIP_PATH, {});
  return {
    memberships:
      parsed.memberships && typeof parsed.memberships === 'object'
        ? parsed.memberships
        : {},
    requests: Array.isArray(parsed.requests) ? parsed.requests : [],
    codes: Array.isArray(parsed.codes) ? parsed.codes : [],
    siteConfig:
      parsed.siteConfig && typeof parsed.siteConfig === 'object'
        ? { ...DEFAULT_SITE_CONFIG, ...parsed.siteConfig }
        : { ...DEFAULT_SITE_CONFIG },
    securityEvents: Array.isArray(parsed.securityEvents)
      ? parsed.securityEvents
      : [],
  };
}

function writeMembershipStore(data: MembershipStoreData): void {
  writeJsonAtomic(MEMBERSHIP_PATH, data);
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

function readTeamsStore(): StoredTeamWorkspace[] {
  const parsed = readJsonSafe<unknown>(TEAMS_PATH, []);
  return Array.isArray(parsed) ? (parsed as StoredTeamWorkspace[]) : [];
}

function writeTeamsStore(items: StoredTeamWorkspace[]): void {
  writeJsonAtomic(TEAMS_PATH, items);
}

type SyncedAppChannel =
  | 'whatsapp'
  | 'telegram'
  | 'sms'
  | 'instagram'
  | 'email'
  | 'slack'
  | 'custom';

type ChatDeliveryChannel =
  | 'notification-sync'
  | 'device-relay'
  | 'direct-link'
  | 'whatsapp-cloud-api';

interface StoredChatMessage {
  id: string;
  threadId: string;
  direction: 'inbound' | 'outbound';
  senderName: string;
  text: string;
  deliveryChannel: ChatDeliveryChannel;
  status: 'received' | 'sent' | 'queued-on-device' | 'opened-link' | 'failed';
  deviceId?: string;
  deviceName?: string;
  errorDetail?: string;
  createdAt: string;
}

interface StoredChatThread {
  id: string;
  ownerAccountKey: string;
  app: SyncedAppChannel;
  appLabel: string;
  contactName: string;
  contactHandle: string;
  deviceId?: string;
  deviceName?: string;
  unreadCount: number;
  lastMessagePreview: string;
  lastMessageAt: string;
  messages: StoredChatMessage[];
}

interface StoredBridgeTokenRecord {
  ownerAccountKey: string;
  tokenHash: string;
  createdAt: string;
}

interface StoredChatConsentRecord {
  ownerAccountKey: string;
  permissionAcceptedAt: string;
  agreementAcceptedAt: string;
}

interface ChatBridgeStoreData {
  threads: StoredChatThread[];
  tokens: StoredBridgeTokenRecord[];
  consents: StoredChatConsentRecord[];
}

function readChatBridgeStore(): ChatBridgeStoreData {
  const parsed = readJsonSafe<Partial<ChatBridgeStoreData>>(CHAT_BRIDGE_PATH, {});
  return {
    threads: Array.isArray(parsed.threads) ? parsed.threads : [],
    tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
    consents: Array.isArray(parsed.consents) ? parsed.consents : [],
  };
}

function writeChatBridgeStore(data: ChatBridgeStoreData): void {
  writeJsonAtomic(CHAT_BRIDGE_PATH, data);
}

const VALID_SYNCED_APPS: SyncedAppChannel[] = [
  'whatsapp',
  'telegram',
  'sms',
  'instagram',
  'email',
  'slack',
  'custom',
];

function normalizeSyncedApp(raw: unknown): { app: SyncedAppChannel; appLabel: string } {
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
  const exact = VALID_SYNCED_APPS.find((k) => k === lower);
  if (exact) {
    return { app: exact, appLabel: exact.charAt(0).toUpperCase() + exact.slice(1) };
  }
  return {
    app: 'custom',
    appLabel: cleanString(raw, 32, 'Mobile App'),
  };
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, 18);
}

function buildAppDeepLink(
  app: SyncedAppChannel,
  contactHandle: string,
  text: string
): string {
  const encodedText = encodeURIComponent(text.slice(0, 400));
  const digits = normalizePhoneDigits(contactHandle);
  if (app === 'whatsapp') {
    if (digits.length >= 7) {
      return `https://wa.me/${digits}?text=${encodedText}`;
    }
    return `https://api.whatsapp.com/send?text=${encodedText}`;
  }
  if (app === 'sms') {
    return digits ? `sms:${digits}?body=${encodedText}` : `sms:?body=${encodedText}`;
  }
  if (app === 'telegram') {
    const cleanHandle = contactHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
    if (cleanHandle) {
      return `https://t.me/${cleanHandle}`;
    }
    return `tg://msg?text=${encodedText}`;
  }
  if (app === 'email') {
    const addr = contactHandle.trim().slice(0, 120);
    return `mailto:${encodeURIComponent(addr)}?body=${encodedText}`;
  }
  if (app === 'instagram') {
    const cleanHandle = contactHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
    return cleanHandle
      ? `https://www.instagram.com/${cleanHandle}/`
      : 'https://www.instagram.com/direct/inbox/';
  }
  return `https://wa.me/${digits}?text=${encodedText}`;
}

function isWhatsAppCloudConfigured(): boolean {
  return Boolean(
    (process.env.WHATSAPP_ACCESS_TOKEN || '').trim() &&
      (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  );
}

function recordSecurityEvent(
  type: SecurityEventItem['type'],
  actorKey: string,
  detail: string,
  sourceIp = 'system'
): void {
  const m = readMembershipStore();
  const entry: SecurityEventItem = {
    id: crypto.randomUUID(),
    type,
    actorKey: actorKey.slice(0, 120),
    detail: detail.slice(0, 260),
    sourceIp: sourceIp.slice(0, 64),
    createdAt: new Date().toISOString(),
  };
  m.securityEvents = [entry, ...m.securityEvents].slice(0, 120);
  writeMembershipStore(m);
}

function signOperatorId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', OPERATOR_HMAC_SECRET)
    .update(sessionId)
    .digest('hex');
  return `${sessionId}.${sig}`;
}

function verifyOperatorToken(raw: string): string | null {
  const cleaned = raw.trim();
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = cleaned.slice(0, dotIdx);
  const sig = cleaned.slice(dotIdx + 1);
  if (!/^[a-zA-Z0-9_-]{6,80}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(sig)) {
    return null;
  }
  const expected = crypto
    .createHmac('sha256', OPERATOR_HMAC_SECRET)
    .update(sessionId)
    .digest('hex');
  try {
    if (
      crypto.timingSafeEqual(
        Buffer.from(sig, 'utf8'),
        Buffer.from(expected, 'utf8')
      )
    ) {
      return sessionId;
    }
  } catch {
    return null;
  }
  return null;
}

function isSafeAppLaunchUri(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/^(javascript|vbscript|data|file|blob):/i.test(trimmed)) return false;
  return /^[a-z][a-z0-9+.-]*:(?:\/\/)?[^\s<>"{}|\\^`]+$/i.test(trimmed);
}

const VALID_APP_CATS = new Set([
  'Social',
  'Media',
  'Communication',
  'Utility',
  'Browser',
  'Custom',
]);

function sanitizeMobileApps(raw: unknown): MobileAppEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: MobileAppEntry[] = [];
  for (const item of raw.slice(0, 60)) {
    const a = (item || {}) as Record<string, unknown>;
    const name = typeof a.name === 'string' ? a.name.trim().slice(0, 60) : '';
    const uri =
      typeof a.packageOrUri === 'string'
        ? a.packageOrUri.trim().slice(0, 320)
        : '';
    if (!name || !uri || !isSafeAppLaunchUri(uri)) continue;
    const rawCat = typeof a.category === 'string' ? a.category.trim() : 'Custom';
    const category = VALID_APP_CATS.has(rawCat)
      ? (rawCat as MobileAppEntry['category'])
      : 'Custom';
    const rawSrc = typeof a.source === 'string' ? a.source : 'preset';
    const source =
      rawSrc === 'android-bridge' || rawSrc === 'user' ? rawSrc : 'preset';
    out.push({
      id:
        (typeof a.id === 'string' ? a.id.trim().slice(0, 64) : '') ||
        crypto.randomUUID(),
      name,
      packageOrUri: uri,
      category,
      platform:
        typeof a.platform === 'string'
          ? a.platform.trim().slice(0, 40)
          : 'Mobile',
      source,
    });
  }
  return out;
}

function getEffectiveMembership(
  accountKey: string,
  isAdmin: boolean
): {
  tier: 'local' | 'member' | 'admin';
  status: AccountStatus;
  source: string;
  planId: MembershipPlanId;
  planName: string;
  customerSegment: CustomerSegment;
  billingCycle: BillingCycle;
  pricePkr: number;
  maxDevices: number;
  organizationName?: string;
  expiresAt?: string;
  siteConfig: SiteGovernanceConfig;
} {
  const mStore = readMembershipStore();
  if (isAdmin) {
    return {
      tier: 'admin',
      status: 'active',
      source: 'verified-admin',
      planId: 'admin_verified',
      planName: 'Verified Admin Full Control',
      customerSegment: 'company',
      billingCycle: 'none',
      pricePkr: 0,
      maxDevices: 50,
      siteConfig: mStore.siteConfig,
    };
  }
  const rec = mStore.memberships[accountKey];
  if (!rec) {
    const free = MEMBERSHIP_PLAN_CATALOG.free_local;
    return {
      tier: 'local',
      status: 'active',
      source: 'default',
      planId: free.id,
      planName: free.label,
      customerSegment: free.customerSegment,
      billingCycle: free.billingCycle,
      pricePkr: free.pricePkr,
      maxDevices: free.maxDevices,
      siteConfig: mStore.siteConfig,
    };
  }
  const expired =
    rec.tier === 'member' &&
    Boolean(rec.expiresAt) &&
    Date.now() > Date.parse(rec.expiresAt || '');
  const effectiveTier: StoredTier =
    rec.tier === 'member' && !expired ? 'member' : 'local';
  const planMeta = resolvePlanCatalog(
    effectiveTier === 'member' ? rec.planId : 'free_local',
    effectiveTier
  );
  return {
    tier: effectiveTier,
    status: rec.status === 'suspended' ? 'suspended' : 'active',
    source: expired ? 'expired' : rec.source || 'admin-grant',
    planId: planMeta.id,
    planName: planMeta.label,
    customerSegment: rec.customerSegment || planMeta.customerSegment,
    billingCycle: rec.billingCycle || planMeta.billingCycle,
    pricePkr: typeof rec.pricePkr === 'number' ? rec.pricePkr : planMeta.pricePkr,
    maxDevices: planMeta.maxDevices,
    organizationName: rec.organizationName,
    expiresAt: rec.expiresAt,
    siteConfig: mStore.siteConfig,
  };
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

const VALID_MIND_DOMAINS = [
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
] as const;

const VALID_MIND_ACTIONS = [
  'none',
  'navigate',
  'create-task',
  'create-note',
  'create-project',
  'run-audit',
] as const;

interface MindSkillRecord {
  id: string;
  conceptTitle: string;
  domain: (typeof VALID_MIND_DOMAINS)[number];
  conceptTags: string[];
  corePrinciple: string;
  explanation: string;
  howToSteps: string[];
  actionType: (typeof VALID_MIND_ACTIONS)[number];
  actionTarget?: string;
  source: 'built-in' | 'admin-trained' | 'community-promoted';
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

function readMindStore(): MindStoreData {
  const parsed = readJsonSafe<Partial<MindStoreData>>(MIND_PATH, {});
  return {
    trainedSkills: Array.isArray(parsed.trainedSkills)
      ? parsed.trainedSkills
      : [],
    disabledBuiltinIds: Array.isArray(parsed.disabledBuiltinIds)
      ? parsed.disabledBuiltinIds
      : [],
    candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
  };
}

function writeMindStore(data: MindStoreData): void {
  writeJsonAtomic(MIND_PATH, data);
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
  workspace: {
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
  };
}

function readAccountsStore(): StoredAccountSnapshot[] {
  const parsed = readJsonSafe<unknown>(ACCOUNTS_PATH, []);
  return Array.isArray(parsed) ? (parsed as StoredAccountSnapshot[]) : [];
}

function writeAccountsStore(records: StoredAccountSnapshot[]): void {
  writeJsonAtomic(ACCOUNTS_PATH, records);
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

function readMailStore(): StoredCtrlMailMessage[] {
  const parsed = readJsonSafe<unknown>(MAIL_PATH, []);
  return Array.isArray(parsed) ? (parsed as StoredCtrlMailMessage[]) : [];
}

function writeMailStore(messages: StoredCtrlMailMessage[]): void {
  writeJsonAtomic(MAIL_PATH, messages);
}

type BackgroundActionType =
  | 'http-webhook'
  | 'create-task'
  | 'create-note'
  | 'ctrl-alert';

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

function readSchedulesStore(): StoredBackgroundSchedule[] {
  const parsed = readJsonSafe<unknown>(SCHEDULES_PATH, []);
  return Array.isArray(parsed) ? (parsed as StoredBackgroundSchedule[]) : [];
}

function writeSchedulesStore(schedules: StoredBackgroundSchedule[]): void {
  writeJsonAtomic(SCHEDULES_PATH, schedules);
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

function readHooksStore(): StoredWebhookEndpoint[] {
  const parsed = readJsonSafe<unknown>(HOOKS_PATH, []);
  return Array.isArray(parsed) ? (parsed as StoredWebhookEndpoint[]) : [];
}

function writeHooksStore(hooks: StoredWebhookEndpoint[]): void {
  writeJsonAtomic(HOOKS_PATH, hooks);
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function toPublicHook(hook: StoredWebhookEndpoint) {
  return {
    id: hook.id,
    name: hook.name,
    actionType: hook.actionType,
    enabled: hook.enabled,
    triggerCount: hook.triggerCount,
    lastTriggeredAt: hook.lastTriggeredAt,
    recentEvents: hook.recentEvents,
    createdAt: hook.createdAt,
  };
}

function buildCtrlMailAddress(seed: string, fallbackKey = 'operator'): string {
  const base = (seed.includes('@') ? seed.split('@')[0] : seed)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
  const safeSlug = base.length >= 2 ? base : fallbackKey.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 16) || 'operator';
  return `${safeSlug}@ctrl.local`;
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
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

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function getBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

async function verifyFirebaseUserToken(token: string): Promise<{
  ok: boolean;
  uid?: string;
  email?: string;
}> {
  if (!token) return { ok: false };
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    return {
      ok: Boolean(decoded.uid),
      uid: decoded.uid,
      email: decoded.email || undefined,
    };
  } catch {
    return { ok: false };
  }
}

async function verifyAdminFirebaseToken(token: string): Promise<{
  ok: boolean;
  reason?: 'unauthenticated' | 'forbidden';
}> {
  if (!token) return { ok: false, reason: 'unauthenticated' };
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    if (decoded.email_verified !== true || email !== ADMIN_EMAIL) {
      return { ok: false, reason: 'forbidden' };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'unauthenticated' };
  }
}

async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = getBearerToken(req);
  const verification = await verifyAdminFirebaseToken(token);
  if (!verification.ok) {
    const status = verification.reason === 'forbidden' ? 403 : 401;
    res.status(status).json({
      ok: false,
      error:
        status === 403
          ? 'Restricted to authorized CTRL Admin account.'
          : 'Admin sign-in required.',
    });
    return;
  }
  next();
}

function cleanString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 0) return true;
  if (a === 192 && b === 0 && parts[2] === 2) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isBlockedIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (net.isIPv4(lower)) {
    return isBlockedIpv4(lower);
  }
  if (!net.isIPv6(lower)) return true;

  // IPv4-mapped IPv6 addresses e.g. ::ffff:127.0.0.1
  if (lower.startsWith('::ffff:')) {
    const v4Part = lower.slice(7);
    if (net.isIPv4(v4Part)) return isBlockedIpv4(v4Part);
    return true;
  }

  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (lower.startsWith('ff')) return true; // Multicast ff00::/8
  return false;
}

async function validatePublicHostname(rawHost: string): Promise<
  | { ok: true; host: string; resolvedIp: string }
  | { ok: false; error: string }
> {
  const host = rawHost.trim().toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return {
      ok: false,
      error:
        'Local/private hostnames cannot be accessed from cloud server (use Local Bridge Agent or browser WebSockets).',
    };
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      return {
        ok: false,
        error: 'Private, loopback, or metadata IP addresses are blocked.',
      };
    }
    return { ok: true, host, resolvedIp: host };
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved || resolved.length === 0) {
      return { ok: false, error: 'Could not resolve hostname.' };
    }
    for (const entry of resolved) {
      if (isBlockedIp(entry.address)) {
        return {
          ok: false,
          error: 'Target hostname resolves to a restricted network range.',
        };
      }
    }
    return { ok: true, host, resolvedIp: resolved[0].address };
  } catch {
    return { ok: false, error: 'DNS lookup failed for target hostname.' };
  }
}

async function validatePublicHttpsEndpoint(rawUrl: string): Promise<
  | { ok: true; url: URL }
  | { ok: false; error: string }
> {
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

  const hostCheck = await validatePublicHostname(parsed.hostname);
  if (!hostCheck.ok) {
    return { ok: false, error: hostCheck.error };
  }
  return { ok: true, url: parsed };
}

const VALID_DEVICE_KINDS: DeviceKind[] = [
  'Mobile',
  'Desktop',
  'Laptop',
  'Server',
];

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

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '');
    if (proto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (IS_PROD) {
      res.setHeader('X-Frame-Options', 'DENY');
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  const configuredOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const trustedOrigins = new Set<string>([
    'https://ctrl.uq277393.workers.dev',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    ...(configuredOrigin ? [configuredOrigin] : []),
  ]);

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
    if (
      reqOrigin &&
      (trustedOrigins.has(reqOrigin) ||
        reqOrigin.endsWith('.run.app') ||
        reqOrigin.endsWith('.workers.dev'))
    ) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-CTRL-Session, X-CTRL-Name, X-CTRL-Operator-Token'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // --- HTTP SERVER & REAL-TIME WEBSOCKET REGISTRIES ---
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  const deviceSockets = new Map<string, Set<WebSocket>>();
  const workspaceSockets = new Map<string, Set<WebSocket>>();
  const adminFleetSockets = new Set<WebSocket>();

  function sendWsJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function pushToDevice(deviceId: string, payload: unknown): boolean {
    const set = deviceSockets.get(deviceId);
    if (!set || set.size === 0) return false;
    let delivered = false;
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN) {
        sendWsJson(ws, payload);
        delivered = true;
      }
    }
    return delivered;
  }

  function pushToWorkspace(accountKey: string, payload: unknown): void {
    const set = workspaceSockets.get(accountKey);
    if (!set) return;
    for (const ws of set) {
      sendWsJson(ws, payload);
    }
  }

  function notifyAdminFleet(event: string): void {
    for (const ws of adminFleetSockets) {
      sendWsJson(ws, { type: 'fleet:update', event, at: new Date().toISOString() });
    }
  }

  // --- OPERATOR HMAC SESSION TOKEN ISSUANCE ---
  app.post('/api/session/operator', (req: Request, res: Response) => {
    const mStore = readMembershipStore();
    if (!mStore.siteConfig.allowOperatorLogins) {
      res.status(403).json({
        ok: false,
        error:
          'New guest operator logins are currently paused by the Admin. Please sign in with Google.',
      });
      return;
    }
    const existingToken = cleanString(req.headers['x-ctrl-operator-token'], 200);
    const verifiedExisting = existingToken
      ? verifyOperatorToken(existingToken)
      : null;
    if (verifiedExisting) {
      res.json({
        ok: true,
        sessionId: verifiedExisting,
        operatorToken: existingToken,
      });
      return;
    }
    const sessionId = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    const operatorToken = signOperatorId(sessionId);
    res.json({ ok: true, sessionId, operatorToken });
  });

  // --- ADMIN VERIFICATION STATUS ---
  app.get('/api/admin/status', async (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const verification = await verifyAdminFirebaseToken(token);
    res.json({ ok: true, isAdmin: verification.ok });
  });

  // --- FULL WEBSITE ADMIN PANEL GOVERNANCE & OVERVIEW ---
  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const mStore = readMembershipStore();
    const accounts = readAccountsStore();
    const now = Date.now();

    const codes = mStore.codes.map((c) => ({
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

    const requests = [...mStore.requests].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    res.json({
      ok: true,
      siteConfig: mStore.siteConfig,
      memberships: mStore.memberships,
      requests,
      codes,
      securityEvents: mStore.securityEvents.slice(0, 60),
      allDevices: store.devices.map((d) => toPublicDevice(d, now)),
      accountSummaries: accounts.map((a) => ({
        accountKey: a.accountKey,
        uid: a.uid,
        displayName: a.displayName,
        email: a.email,
        authMode: a.authMode,
      })),
      stats: {
        totalAccounts: accounts.length,
        proMembers: Object.values(mStore.memberships).filter(
          (m) => m.tier === 'member' && m.status !== 'suspended'
        ).length,
        suspendedAccounts: Object.values(mStore.memberships).filter(
          (m) => m.status === 'suspended'
        ).length,
        pendingRequests: requests.filter((r) => r.status === 'pending').length,
        totalDevices: store.devices.length,
        onlineDevices: store.devices.filter(
          (d) => now - Date.parse(d.lastSeen) < 25000
        ).length,
      },
    });
  });

  app.post('/api/admin/site-config', requireAdmin, (req: Request, res: Response) => {
    const mStore = readMembershipStore();
    const prevBroadcast = mStore.siteConfig.broadcastMessage;
    const prevAnnouncedAt = mStore.siteConfig.updateAnnouncedAt || '';
    const rawApkUrl =
      typeof req.body?.apkDownloadUrl === 'string'
        ? req.body.apkDownloadUrl.trim().slice(0, 500)
        : mStore.siteConfig.apkDownloadUrl || '';
    const safeApkUrl =
      !rawApkUrl || isValidHttpUrl(rawApkUrl) || rawApkUrl.startsWith('/')
        ? rawApkUrl
        : mStore.siteConfig.apkDownloadUrl || '';
    const nextConfig: SiteGovernanceConfig = {
      maintenanceMode:
        typeof req.body?.maintenanceMode === 'boolean'
          ? req.body.maintenanceMode
          : mStore.siteConfig.maintenanceMode,
      maintenanceMessage: cleanString(
        req.body?.maintenanceMessage,
        240,
        mStore.siteConfig.maintenanceMessage
      ),
      localMobileOnlyMode:
        typeof req.body?.localMobileOnlyMode === 'boolean'
          ? req.body.localMobileOnlyMode
          : mStore.siteConfig.localMobileOnlyMode,
      allowOperatorLogins:
        typeof req.body?.allowOperatorLogins === 'boolean'
          ? req.body.allowOperatorLogins
          : mStore.siteConfig.allowOperatorLogins,
      broadcastMessage:
        typeof req.body?.broadcastMessage === 'string'
          ? req.body.broadcastMessage.trim().slice(0, 260)
          : mStore.siteConfig.broadcastMessage,
      latestAppVersion:
        typeof req.body?.latestAppVersion === 'string'
          ? req.body.latestAppVersion.trim().slice(0, 40)
          : mStore.siteConfig.latestAppVersion || '2.4.0',
      apkDownloadUrl: safeApkUrl,
      updateReleaseNotes:
        typeof req.body?.updateReleaseNotes === 'string'
          ? req.body.updateReleaseNotes.trim().slice(0, 320)
          : mStore.siteConfig.updateReleaseNotes || '',
      updateAnnouncedAt:
        typeof req.body?.updateAnnouncedAt === 'string'
          ? req.body.updateAnnouncedAt.trim().slice(0, 64)
          : prevAnnouncedAt,
      updatedAt: new Date().toISOString(),
    };
    mStore.siteConfig = nextConfig;
    writeMembershipStore(mStore);

    if (
      nextConfig.broadcastMessage &&
      nextConfig.broadcastMessage !== prevBroadcast
    ) {
      for (const [, set] of workspaceSockets) {
        for (const ws of set) {
          sendWsJson(ws, {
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
      for (const [, set] of workspaceSockets) {
        for (const ws of set) {
          sendWsJson(ws, {
            type: 'app:update-available',
            latestAppVersion: nextConfig.latestAppVersion,
            apkDownloadUrl: nextConfig.apkDownloadUrl,
            updateReleaseNotes: nextConfig.updateReleaseNotes,
            updateAnnouncedAt: nextConfig.updateAnnouncedAt,
          });
        }
      }
    }

    res.json({ ok: true, siteConfig: nextConfig });
  });

  app.post(
    '/api/admin/accounts/:accountKey/membership',
    requireAdmin,
    (req: Request, res: Response) => {
      const rawTarget = cleanString(req.params.accountKey, 160);
      if (!rawTarget) {
        res.status(400).json({ ok: false, error: 'Missing accountKey or email.' });
        return;
      }
      let accountKey = rawTarget;
      if (rawTarget.includes('@')) {
        const accounts = readAccountsStore();
        const found = accounts.find(
          (a) => (a.email || '').trim().toLowerCase() === rawTarget.toLowerCase()
        );
        if (!found) {
          res.status(404).json({
            ok: false,
            error: `No signed-in user found with email ${rawTarget}. They need to sign in at least once first.`,
          });
          return;
        }
        accountKey = found.accountKey;
      }
      const mStore = readMembershipStore();
      const existing = mStore.memberships[accountKey];
      const requestedTier: StoredTier =
        req.body?.tier === 'member'
          ? 'member'
          : req.body?.tier === 'local'
            ? 'local'
            : existing?.tier || 'local';
      const requestedPlan = resolvePlanCatalog(
        req.body?.planId || (requestedTier === 'local' ? 'free_local' : existing?.planId),
        requestedTier
      );
      const tier: StoredTier =
        req.body?.tier === 'local' ? 'local' : requestedPlan.tier;
      const status: AccountStatus =
        req.body?.status === 'suspended'
          ? 'suspended'
          : req.body?.status === 'active'
            ? 'active'
            : existing?.status || 'active';
      const organizationName = cleanString(
        req.body?.organizationName,
        100,
        existing?.organizationName || ''
      );
      const durationDaysRaw = Number(req.body?.durationDays);
      let expiresAt: string | undefined = undefined;
      if (tier === 'member') {
        if (Number.isFinite(durationDaysRaw) && durationDaysRaw > 0) {
          expiresAt = new Date(
            Date.now() + durationDaysRaw * 86400 * 1000
          ).toISOString();
        } else if (req.body?.unlimited !== true && requestedPlan.durationDays > 0) {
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
      mStore.memberships[accountKey] = updated;
      writeMembershipStore(mStore);

      recordSecurityEvent(
        status === 'suspended' ? 'account-suspended' : 'membership-changed',
        accountKey,
        `Admin set ${accountKey}: ${updated.planId} (tier=${tier}, status=${status})`
      );

      pushToWorkspace(accountKey, {
        type: 'membership:updated',
        tier,
        planId: updated.planId,
        status,
      });

      res.json({ ok: true, membership: updated });
    }
  );

  app.post(
    '/api/admin/membership-requests/:id/resolve',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 80);
      const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
      const mStore = readMembershipStore();
      const target = mStore.requests.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({ ok: false, error: 'Request not found.' });
        return;
      }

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
        mStore.memberships[target.ownerAccountKey] = {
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
        recordSecurityEvent(
          'membership-changed',
          target.ownerAccountKey,
          `Approved ${chosenPlan.label} (PKR ${chosenPlan.pricePkr}) for ${target.displayName}`
        );
      }
      writeMembershipStore(mStore);

      pushToWorkspace(target.ownerAccountKey, {
        type: 'membership:updated',
        tier: decision === 'approved' ? 'member' : 'local',
        planId: decision === 'approved' ? chosenPlan.id : 'free_local',
        status: 'active',
        decision,
      });

      res.json({ ok: true, request: target });
    }
  );

  app.post(
    '/api/admin/membership-codes',
    requireAdmin,
    (req: Request, res: Response) => {
      const label = cleanString(req.body?.label, 80, 'CTRL Pro Pass');
      const chosenPlan = resolvePlanCatalog(req.body?.planId, 'member');
      const maxUsesRaw = Number(req.body?.maxUses);
      const maxUses =
        Number.isFinite(maxUsesRaw) && maxUsesRaw >= 1 && maxUsesRaw <= 500
          ? Math.round(maxUsesRaw)
          : 1;
      const hoursRaw = Number(req.body?.expiresInHours);
      const hours =
        Number.isFinite(hoursRaw) && hoursRaw >= 1 && hoursRaw <= 8760
          ? hoursRaw
          : 168;

      const rawCode = `CTRL-PRO-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const item: MembershipCodeItem = {
        id: crypto.randomUUID(),
        codeHash: sha256(rawCode),
        label,
        planId: chosenPlan.tier === 'member' ? chosenPlan.id : 'personal_monthly',
        maxUses,
        usedCount: 0,
        revoked: false,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
      };

      const mStore = readMembershipStore();
      mStore.codes = [item, ...mStore.codes].slice(0, 60);
      writeMembershipStore(mStore);

      res.json({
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
  );

  app.delete(
    '/api/admin/membership-codes/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 80);
      const mStore = readMembershipStore();
      mStore.codes = mStore.codes.filter((c) => c.id !== id);
      writeMembershipStore(mStore);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/devices/:id/lock',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 80);
      const store = readStore();
      const device = store.devices.find((d) => d.id === id);
      if (!device) {
        res.status(404).json({ ok: false, error: 'Device not found.' });
        return;
      }
      device.locked =
        typeof req.body?.locked === 'boolean' ? req.body.locked : !device.locked;
      writeStore(store);
      pushToDevice(device.id, {
        type: 'device-lock-changed',
        locked: device.locked,
      });
      notifyAdminFleet('device-lock-toggled');
      res.json({ ok: true, locked: device.locked });
    }
  );

  // --- SELF-SERVICE MEMBERSHIP STATUS, REQUEST & CODE REDEMPTION ---
  app.get('/api/membership/status', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok) {
      const mStore = readMembershipStore();
      res.json({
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
        siteConfig: mStore.siteConfig,
        myRequests: [],
      });
      return;
    }

    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    const mStore = readMembershipStore();
    const myRequests = mStore.requests
      .filter((r) => r.ownerAccountKey === caller.accountKey)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 10);

    res.json({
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
  });

  app.post('/api/membership/request', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({
        ok: false,
        error: 'Verified session required to submit a membership request.',
      });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }

    const selectedPlan = resolvePlanCatalog(req.body?.planId, 'member');
    const organizationName = cleanString(req.body?.organizationName, 100);
    const paymentReference = cleanString(req.body?.paymentReference, 120);
    const reason = cleanString(
      req.body?.reason,
      400,
      `Requesting ${selectedPlan.label} (PKR ${selectedPlan.pricePkr.toLocaleString()}).`
    );
    const mStore = readMembershipStore();
    const existingPending = mStore.requests.find(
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
      writeMembershipStore(mStore);
      notifyAdminFleet('membership-request');
      res.json({ ok: true, request: existingPending, updatedPending: true });
      return;
    }

    const item: MembershipRequestItem = {
      id: crypto.randomUUID(),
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
    mStore.requests = [item, ...mStore.requests].slice(0, 150);
    writeMembershipStore(mStore);
    notifyAdminFleet('membership-request');

    res.json({ ok: true, request: item });
  });

  app.post('/api/membership/redeem', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({
        ok: false,
        error: 'Verified session required to redeem an activation code.',
      });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }

    const rawCode = cleanString(req.body?.code, 64).toUpperCase();
    if (!rawCode) {
      res.status(400).json({ ok: false, error: 'Enter your activation code.' });
      return;
    }

    const mStore = readMembershipStore();
    const hash = sha256(rawCode);
    const target = mStore.codes.find((c) => safeEqualHex(c.codeHash, hash));
    if (!target || target.revoked) {
      res.status(404).json({ ok: false, error: 'Invalid activation code.' });
      return;
    }
    if (Date.now() >= Date.parse(target.expiresAt)) {
      res.status(410).json({ ok: false, error: 'This activation code has expired.' });
      return;
    }
    if (target.usedCount >= target.maxUses) {
      res.status(410).json({
        ok: false,
        error: 'This activation code has reached its usage limit.',
      });
      return;
    }

    const now = new Date().toISOString();
    target.usedCount += 1;
    const planMeta = resolvePlanCatalog(target.planId, 'member');
    const expiresAt =
      planMeta.durationDays > 0
        ? new Date(Date.now() + planMeta.durationDays * 86400 * 1000).toISOString()
        : undefined;
    mStore.memberships[caller.accountKey] = {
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
    writeMembershipStore(mStore);

    recordSecurityEvent(
      'membership-changed',
      caller.accountKey,
      `Activated ${planMeta.label} via code "${target.label}"`,
      cleanString(req.ip || '', 64)
    );
    notifyAdminFleet('membership-redeemed');

    res.json({ ok: true, tier: 'member', planId: planMeta.id });
  });

  // --- PERSONAL MOBILE DEVICE PAIRING & ANTI-HIJACK ROBOT CONTROL ---
  app.get('/api/my-devices', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const store = readStore();
    const mStore = readMembershipStore();
    const now = Date.now();
    const myDevices = store.devices
      .filter((d) => d.ownerAccountKey === caller.accountKey)
      .map((d) => toPublicDevice(d, now));

    const mySecurityEvents = mStore.securityEvents
      .filter((ev) => ev.actorKey === caller.accountKey || ev.detail.includes(caller.accountKey))
      .slice(0, 15);

    res.json({
      ok: true,
      devices: myDevices,
      securityEvents: mySecurityEvents,
    });
  });

  app.post('/api/my-devices/pair', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }
    if (eff.siteConfig.maintenanceMode && !caller.isAdmin) {
      res.status(503).json({
        ok: false,
        error: eff.siteConfig.maintenanceMessage,
      });
      return;
    }
    if (req.body?.agreementAccepted !== true && req.body?.agreementAccepted !== 'true' && req.body?.agreementAccepted !== 1) {
      res.status(400).json({
        ok: false,
        error: 'Please accept the User Agreement and Owner Authorization checkbox before generating a pairing link.',
      });
      return;
    }

    const store = readStore();
    const ownedCount = store.devices.filter(
      (d) => d.ownerAccountKey === caller.accountKey
    ).length;
    const maxDevices = eff.maxDevices;
    if (ownedCount >= maxDevices) {
      res.status(403).json({
        ok: false,
        error: `Your ${eff.planName} plan allows up to ${maxDevices} paired mobile/device robots. Remove an older device or upgrade your plan for more slots.`,
      });
      return;
    }

    const label = cleanString(req.body?.label, 80, 'My Mobile Robot');
    const rawMins = Number(req.body?.expiresInMinutes);
    const minutes =
      Number.isFinite(rawMins) && rawMins >= 5 && rawMins <= 1440 ? rawMins : 30;

    const rawToken = crypto.randomBytes(24).toString('hex');
    const pairingPin = String(crypto.randomInt(100000, 1000000));
    const pinSalt = crypto.randomBytes(12).toString('hex');

    const invite: InviteRecord = {
      id: crypto.randomUUID(),
      tokenHash: sha256(rawToken),
      ownerAccountKey: caller.accountKey,
      ownerName: caller.displayName,
      ownerEmail: caller.email,
      pinSalt,
      pinHash: sha256(`${pairingPin}:${pinSalt}`),
      failedAttempts: 0,
      scope: 'personal',
      label,
      singleUse: true,
      usedCount: 0,
      revoked: false,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + minutes * 60 * 1000).toISOString(),
    };

    store.invites = [invite, ...store.invites].slice(0, 80);
    writeStore(store);

    res.json({
      ok: true,
      token: rawToken,
      pairingPin,
      pairPath: `/?pair=${rawToken}`,
      invite: {
        id: invite.id,
        label: invite.label,
        expiresAt: invite.expiresAt,
      },
    });
  });

  // --- SAME-ACCOUNT DIRECT CONNECT REQUESTS (CONFIRM POPUP, NO LINK) ---
  app.post('/api/my-devices/connect-request', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }
    if (eff.siteConfig.maintenanceMode && !caller.isAdmin) {
      res.status(503).json({ ok: false, error: eff.siteConfig.maintenanceMessage });
      return;
    }
    const agreementOk =
      req.body?.agreementAccepted === true ||
      req.body?.agreementAccepted === 'true' ||
      req.body?.agreementAccepted === 1;
    if (!agreementOk) {
      res.status(400).json({
        ok: false,
        error: 'Please accept the Owner Authorization & User Agreement checkbox first.',
      });
      return;
    }

    const store = readStore();
    const ownedCount = store.devices.filter(
      (d) => d.ownerAccountKey === caller.accountKey
    ).length;
    if (ownedCount >= eff.maxDevices) {
      res.status(403).json({
        ok: false,
        error: `Your ${eff.planName} plan allows up to ${eff.maxDevices} connected devices. Remove an older device first.`,
      });
      return;
    }

    const rawRequesterMode = cleanString(req.body?.requesterMode, 16, 'mobile');
    const requesterMode: 'desktop' | 'mobile' =
      rawRequesterMode === 'desktop' ? 'desktop' : 'mobile';
    const rawTargetMode = cleanString(req.body?.targetMode, 16, 'any');
    const targetMode: 'any' | 'desktop' | 'mobile' =
      rawTargetMode === 'desktop' || rawTargetMode === 'mobile'
        ? rawTargetMode
        : 'any';

    const record: ConnectRequestRecord = {
      id: crypto.randomUUID(),
      ownerAccountKey: caller.accountKey,
      ownerEmail: caller.email,
      ownerName: caller.displayName,
      requesterSessionId: cleanString(req.body?.requesterSessionId, 128, crypto.randomUUID()),
      requesterDeviceLabel: cleanString(
        req.body?.requesterDeviceLabel,
        80,
        requesterMode === 'mobile' ? 'Mobile Browser' : 'Desktop Browser'
      ),
      requesterMode,
      targetMode,
      verificationCode: String(crypto.randomInt(100000, 1000000)),
      status: 'pending',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    };

    const existingReqs = Array.isArray(store.connectRequests)
      ? store.connectRequests.filter((r) => Date.parse(r.expiresAt) > Date.now() - 60000)
      : [];
    store.connectRequests = [record, ...existingReqs].slice(0, 60);
    writeStore(store);

    pushToWorkspace(caller.accountKey, {
      type: 'connect:request',
      request: record,
    });

    res.json({ ok: true, request: record });
  });

  app.get('/api/my-devices/connect-requests/pending', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const store = readStore();
    const now = Date.now();
    const list = (store.connectRequests || []).filter(
      (r) =>
        r.ownerAccountKey === caller.accountKey &&
        r.status === 'pending' &&
        Date.parse(r.expiresAt) > now
    );
    res.json({ ok: true, requests: list });
  });

  app.post(
    '/api/my-devices/connect-request/:id/respond',
    async (req: Request, res: Response) => {
      const caller = await resolveCallerIdentity(req);
      if (!caller.ok || !caller.strongAuth) {
        res.status(401).json({ ok: false, error: 'Verified session required.' });
        return;
      }
      const reqId = cleanString(req.params.id, 128);
      const store = readStore();
      const allReqs = Array.isArray(store.connectRequests) ? store.connectRequests : [];
      const target = allReqs.find((r) => r.id === reqId);

      if (!target || target.ownerAccountKey !== caller.accountKey) {
        res.status(404).json({ ok: false, error: 'Connection request not found.' });
        return;
      }
      if (target.status !== 'pending') {
        res.status(410).json({ ok: false, error: 'This request has already been handled.' });
        return;
      }
      if (Date.now() >= Date.parse(target.expiresAt)) {
        target.status = 'expired';
        target.resolvedAt = new Date().toISOString();
        store.connectRequests = allReqs;
        writeStore(store);
        res.status(410).json({ ok: false, error: 'This connection request expired.' });
        return;
      }

      const action = cleanString(req.body?.action, 16, 'decline');
      if (action === 'decline') {
        target.status = 'declined';
        target.resolvedAt = new Date().toISOString();
        store.connectRequests = allReqs;
        writeStore(store);
        pushToWorkspace(caller.accountKey, {
          type: 'connect:resolved',
          requestId: target.id,
          status: 'declined',
        });
        res.json({ ok: true, status: 'declined' });
        return;
      }

      const isTrue = (v: unknown) => v === true || v === 'true' || v === 1;
      if (!isTrue(req.body?.permissionConsent) || !isTrue(req.body?.userAgreementAccepted)) {
        res.status(400).json({
          ok: false,
          error: 'Please tick both the User Device Permission and User Agreement checkboxes to confirm.',
        });
        return;
      }

      const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
      const ownedCount = store.devices.filter(
        (d) => d.ownerAccountKey === caller.accountKey
      ).length;
      if (ownedCount >= eff.maxDevices) {
        res.status(403).json({
          ok: false,
          error: `Your ${eff.planName} plan allows up to ${eff.maxDevices} connected devices.`,
        });
        return;
      }

      const deviceName = cleanString(req.body?.deviceName, 80, 'My Laptop');
      const rawKind = cleanString(req.body?.kind, 20, 'Laptop') as DeviceKind;
      const kind: DeviceKind = VALID_DEVICE_KINDS.includes(rawKind) ? rawKind : 'Laptop';
      const deviceToken = crypto.randomBytes(24).toString('hex');
      const nowIso = new Date().toISOString();

      const device: EnrolledDevice = {
        id: crypto.randomUUID(),
        ownerAccountKey: caller.accountKey,
        ownerEmail: caller.email,
        deviceTokenHash: sha256(deviceToken),
        deviceName,
        ownerName: caller.displayName,
        kind,
        platform: cleanString(req.body?.platform, 80, 'Web Browser'),
        cpuCores: cleanString(req.body?.cpuCores, 32, 'Browser'),
        memoryInfo: cleanString(req.body?.memoryInfo, 40, 'Browser Session'),
        viewport: cleanString(req.body?.viewport, 40, '—'),
        battery: cleanString(req.body?.battery, 40, 'Web Session'),
        networkInfo: cleanString(req.body?.networkInfo, 40, 'Online'),
        locked: false,
        strictConfirm: true,
        enrolledAt: nowIso,
        lastSeen: nowIso,
        commands: [],
      };

      target.status = 'approved';
      target.deviceId = device.id;
      target.resolvedAt = nowIso;
      store.connectRequests = allReqs;
      store.devices = [device, ...store.devices];
      writeStore(store);

      notifyAdminFleet('device-enrolled');
      pushToWorkspace(caller.accountKey, {
        type: 'device:updated',
        deviceId: device.id,
        deviceName: device.deviceName,
      });
      pushToWorkspace(caller.accountKey, {
        type: 'connect:resolved',
        requestId: target.id,
        status: 'approved',
        deviceId: device.id,
        deviceName: device.deviceName,
      });

      res.json({
        ok: true,
        status: 'approved',
        deviceId: device.id,
        deviceToken,
        deviceName: device.deviceName,
        kind: device.kind,
      });
    }
  );

  app.post(
    '/api/my-devices/:id/command',
    async (req: Request, res: Response) => {
      const caller = await resolveCallerIdentity(req);
      if (!caller.ok || !caller.strongAuth) {
        res.status(401).json({ ok: false, error: 'Verified session required.' });
        return;
      }
      const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
      if (eff.status === 'suspended') {
        res.status(403).json({ ok: false, error: 'Account is suspended.' });
        return;
      }

      const id = cleanString(req.params.id, 64);
      const store = readStore();
      const device = store.devices.find((d) => d.id === id);
      if (!device) {
        res.status(404).json({ ok: false, error: 'Device not found.' });
        return;
      }

      if (device.ownerAccountKey !== caller.accountKey) {
        recordSecurityEvent(
          'cross-account-blocked',
          caller.accountKey,
          `Blocked cross-account command attempt on device "${device.deviceName}" (${device.id})`,
          cleanString(req.ip || '', 64)
        );
        res.status(403).json({
          ok: false,
          error: 'Security Violation Blocked: You can only control devices paired to your own account.',
        });
        return;
      }

      if (device.locked) {
        recordSecurityEvent(
          'locked-command-blocked',
          caller.accountKey,
          `Blocked command while device "${device.deviceName}" is Security Locked`,
          cleanString(req.ip || '', 64)
        );
        res.status(423).json({
          ok: false,
          error: 'Device Control Lock is ON. Unlock this device before sending commands.',
        });
        return;
      }

      const type = cleanString(req.body?.type, 32) as RemoteCommandType;
      const title = cleanString(req.body?.title, 80, 'CTRL Mobile Command');
      const payload = cleanString(req.body?.payload, 500);

      if (!VALID_CMD_TYPES.includes(type)) {
        res.status(400).json({ ok: false, error: 'Invalid command type.' });
        return;
      }
      if (type === 'open-url' && !isValidHttpUrl(payload)) {
        res.status(400).json({
          ok: false,
          error: 'URL commands must use http:// or https://.',
        });
        return;
      }
      if (type === 'launch-app' && !isSafeAppLaunchUri(payload)) {
        res.status(400).json({
          ok: false,
          error: 'App URI scheme is missing or disallowed.',
        });
        return;
      }
      if (
        type !== 'vibrate' &&
        type !== 'ring-siren' &&
        type !== 'screen-flash' &&
        type !== 'request-location' &&
        !payload
      ) {
        res.status(400).json({ ok: false, error: 'Command payload is required.' });
        return;
      }

      const cmd: RemoteCommand = {
        id: crypto.randomUUID(),
        type,
        title,
        payload: payload || type,
        status: 'queued',
        createdAt: new Date().toISOString(),
      };

      if (pushToDevice(device.id, { type: 'commands', commands: [cmd] })) {
        cmd.status = 'delivered';
      }

      device.commands = [cmd, ...device.commands].slice(0, 25);
      writeStore(store);

      res.json({ ok: true, command: cmd });
    }
  );

  app.post('/api/my-devices/:id/lock', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const id = cleanString(req.params.id, 64);
    const store = readStore();
    const device = store.devices.find((d) => d.id === id);
    if (!device) {
      res.status(404).json({ ok: false, error: 'Device not found.' });
      return;
    }
    if (device.ownerAccountKey !== caller.accountKey) {
      res.status(403).json({ ok: false, error: 'Not authorized for this device.' });
      return;
    }

    device.locked =
      typeof req.body?.locked === 'boolean' ? req.body.locked : !device.locked;
    writeStore(store);

    pushToDevice(device.id, {
      type: 'device-lock-changed',
      locked: device.locked,
    });
    res.json({ ok: true, locked: device.locked });
  });

  app.delete('/api/my-devices/:id', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const id = cleanString(req.params.id, 64);
    const store = readStore();
    const target = store.devices.find((d) => d.id === id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Device not found.' });
      return;
    }
    if (target.ownerAccountKey !== caller.accountKey) {
      res.status(403).json({ ok: false, error: 'Not authorized for this device.' });
      return;
    }

    store.devices = store.devices.filter((d) => d.id !== id);
    writeStore(store);

    const activeSet = deviceSockets.get(id);
    if (activeSet) {
      for (const ws of activeSet) {
        sendWsJson(ws, { type: 'device-revoked' });
        ws.close();
      }
      deviceSockets.delete(id);
    }
    recordSecurityEvent(
      'device-revoked',
      caller.accountKey,
      `Owner revoked device "${target.deviceName}" (${id})`,
      cleanString(req.ip || '', 64)
    );
    notifyAdminFleet('device-removed');

    res.json({ ok: true });
  });

  // --- ADMIN INVITE LINKS ---
  app.get('/api/admin/invites', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const invites = store.invites.map((inv) => ({
      id: inv.id,
      label: inv.label,
      singleUse: inv.singleUse,
      usedCount: inv.usedCount,
      revoked: inv.revoked,
      createdAt: inv.createdAt,
      expiresAt: inv.expiresAt,
      expired: Date.now() >= Date.parse(inv.expiresAt),
    }));
    res.json({ ok: true, invites });
  });

  app.post('/api/admin/invites', requireAdmin, async (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const verified = await verifyFirebaseUserToken(token);
    const label = cleanString(req.body?.label, 80, 'Authorized Device Invite');
    const singleUse = Boolean(req.body?.singleUse);
    const rawMins = Number(req.body?.expiresInMinutes);
    const minutes =
      Number.isFinite(rawMins) && rawMins >= 5 && rawMins <= 10080
        ? rawMins
        : 60;

    const rawToken = crypto.randomBytes(24).toString('hex');
    const pairingPin = String(crypto.randomInt(100000, 1000000));
    const pinSalt = crypto.randomBytes(12).toString('hex');
    const invite: InviteRecord = {
      id: crypto.randomUUID(),
      tokenHash: sha256(rawToken),
      ownerAccountKey: verified.uid ? `fb_${verified.uid}` : 'admin',
      ownerName: 'CTRL Admin',
      ownerEmail: ADMIN_EMAIL,
      pinSalt,
      pinHash: sha256(`${pairingPin}:${pinSalt}`),
      failedAttempts: 0,
      scope: 'admin',
      label,
      singleUse,
      usedCount: 0,
      revoked: false,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + minutes * 60 * 1000).toISOString(),
    };

    const store = readStore();
    store.invites = [invite, ...store.invites].slice(0, 80);
    writeStore(store);

    res.json({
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
  });

  app.delete(
    '/api/admin/invites/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 64);
      const store = readStore();
      store.invites = store.invites.filter((i) => i.id !== id);
      writeStore(store);
      res.json({ ok: true });
    }
  );

  // --- PUBLIC INVITE / PAIR VERIFICATION & 2FA PIN CONSENTED ENROLLMENT ---
  const handleCheckPairInvite = (req: Request, res: Response) => {
    const rawToken = cleanString(req.params.token, 128);
    if (!rawToken) {
      res.status(400).json({ ok: false, error: 'Missing pairing token.' });
      return;
    }

    const store = readStore();
    const invite = store.invites.find((i) => i.tokenHash === sha256(rawToken));

    if (!invite) {
      res.status(404).json({ ok: false, error: 'Pairing link not found.' });
      return;
    }
    if (invite.revoked) {
      res.status(410).json({
        ok: false,
        error: 'This pairing link was revoked or locked after failed PIN checks.',
      });
      return;
    }
    if (Date.now() >= Date.parse(invite.expiresAt)) {
      res.status(410).json({ ok: false, error: 'This pairing link has expired.' });
      return;
    }
    if (invite.singleUse && invite.usedCount >= 1) {
      res
        .status(410)
        .json({ ok: false, error: 'This single-use pairing link was already used.' });
      return;
    }

    res.json({
      ok: true,
      invite: {
        label: invite.label,
        ownerName: invite.ownerName || 'CTRL Account Owner',
        requiresPin: Boolean(invite.pinHash),
        expiresAt: invite.expiresAt,
        singleUse: invite.singleUse,
      },
    });
  };

  app.get('/api/invites/:token', handleCheckPairInvite);
  app.get('/api/pair/:token', handleCheckPairInvite);

  const isConsentTrue = (v: unknown): boolean => v === true || v === 'true' || v === 1;

  const handleCompletePair = (req: Request, res: Response) => {
    const rawToken = cleanString(req.body?.token, 128);
    const hasSplitFields =
      req.body?.permissionConsent !== undefined ||
      req.body?.userAgreementAccepted !== undefined;
    const bothSplitAccepted =
      isConsentTrue(req.body?.permissionConsent) &&
      isConsentTrue(req.body?.userAgreementAccepted);
    const legacyAccepted = !hasSplitFields && isConsentTrue(req.body?.consent);

    if (!bothSplitAccepted && !legacyAccepted) {
      res.status(400).json({
        ok: false,
        error: 'Please tick both the User Device Permission and User Agreement checkboxes to pair this device.',
      });
      return;
    }

    const store = readStore();
    const invite = store.invites.find((i) => i.tokenHash === sha256(rawToken));

    if (!invite || invite.revoked || Date.now() >= Date.parse(invite.expiresAt)) {
      res.status(410).json({
        ok: false,
        error: 'Pairing link is invalid, revoked, or expired.',
      });
      return;
    }
    if (invite.singleUse && invite.usedCount >= 1) {
      res.status(410).json({
        ok: false,
        error: 'This single-use pairing link has already been used.',
      });
      return;
    }

    if (invite.pinHash && invite.pinSalt) {
      const providedPin = cleanString(req.body?.pin, 16);
      const pinMatches =
        providedPin.length >= 4 &&
        safeEqualHex(sha256(`${providedPin}:${invite.pinSalt}`), invite.pinHash);
      if (!pinMatches) {
        invite.failedAttempts = (invite.failedAttempts || 0) + 1;
        const lockedOut = invite.failedAttempts >= 5;
        if (lockedOut) {
          invite.revoked = true;
        }
        writeStore(store);
        recordSecurityEvent(
          lockedOut ? 'pair-lockout' : 'pair-pin-failed',
          invite.ownerAccountKey || 'admin',
          lockedOut
            ? `Pairing link "${invite.label}" locked after 5 failed PIN attempts`
            : `Incorrect pairing PIN attempt (${invite.failedAttempts}/5) for "${invite.label}"`,
          cleanString(req.ip || '', 64)
        );
        res.status(403).json({
          ok: false,
          error: lockedOut
            ? 'Pairing link locked after 5 incorrect PIN attempts. Generate a fresh link from your dashboard.'
            : `Incorrect 6-digit Pairing PIN. ${5 - invite.failedAttempts} attempt(s) remaining.`,
        });
        return;
      }
    }

    const deviceName = cleanString(req.body?.deviceName, 80);
    const ownerName = cleanString(
      req.body?.ownerName,
      60,
      invite.ownerName || 'Device Owner'
    );
    const rawKind = cleanString(req.body?.kind, 20, 'Mobile') as DeviceKind;
    const kind: DeviceKind = VALID_DEVICE_KINDS.includes(rawKind)
      ? rawKind
      : 'Mobile';

    if (!deviceName) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a name for this device.',
      });
      return;
    }

    const deviceToken = crypto.randomBytes(24).toString('hex');
    const now = new Date().toISOString();
    const ownerAccountKey = invite.ownerAccountKey || 'admin';
    const device: EnrolledDevice = {
      id: crypto.randomUUID(),
      ownerAccountKey,
      ownerEmail: invite.ownerEmail,
      deviceTokenHash: sha256(deviceToken),
      deviceName,
      ownerName,
      kind,
      platform: cleanString(req.body?.platform, 80, 'Web Client'),
      cpuCores: cleanString(req.body?.cpuCores, 32, 'Unknown'),
      memoryInfo: cleanString(req.body?.memoryInfo, 40, 'Unavailable'),
      viewport: cleanString(req.body?.viewport, 40, '—'),
      battery: cleanString(req.body?.battery, 40, 'Unavailable'),
      networkInfo: cleanString(req.body?.networkInfo, 40, 'Online'),
      locked: false,
      strictConfirm: req.body?.strictConfirm !== false,
      apps: sanitizeMobileApps(req.body?.apps),
      enrolledAt: now,
      lastSeen: now,
      commands: [],
    };

    invite.usedCount += 1;
    store.devices = [device, ...store.devices];
    writeStore(store);
    notifyAdminFleet('device-enrolled');
    pushToWorkspace(ownerAccountKey, {
      type: 'device:updated',
      deviceId: device.id,
      deviceName: device.deviceName,
    });

    res.json({
      ok: true,
      deviceId: device.id,
      deviceToken,
      deviceName: device.deviceName,
      ownerName: device.ownerName,
    });
  };

  app.post('/api/enroll', handleCompletePair);
  app.post('/api/pair/complete', handleCompletePair);

  // --- ADMIN DEVICE FLEET MANAGEMENT & REMOTE COMMANDS ---
  app.get('/api/admin/devices', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const now = Date.now();
    const devices = store.devices.map((d) => toPublicDevice(d, now));
    res.json({ ok: true, devices });
  });

  app.post(
    '/api/admin/devices/:id/command',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 64);
      const type = cleanString(req.body?.type, 32) as RemoteCommandType;
      const title = cleanString(req.body?.title, 80, 'CTRL Command');
      const payload = cleanString(req.body?.payload, 500);

      if (!VALID_CMD_TYPES.includes(type)) {
        res.status(400).json({ ok: false, error: 'Invalid command type.' });
        return;
      }

      if (type === 'open-url' && !isValidHttpUrl(payload)) {
        res.status(400).json({
          ok: false,
          error: 'URL commands must use http:// or https://.',
        });
        return;
      }

      if (type === 'launch-app' && !isSafeAppLaunchUri(payload)) {
        res.status(400).json({
          ok: false,
          error: 'App URI scheme is missing or disallowed.',
        });
        return;
      }

      if (
        type !== 'vibrate' &&
        type !== 'ring-siren' &&
        type !== 'screen-flash' &&
        type !== 'request-location' &&
        !payload
      ) {
        res
          .status(400)
          .json({ ok: false, error: 'Command payload is required.' });
        return;
      }

      const store = readStore();
      const device = store.devices.find((d) => d.id === id);
      if (!device) {
        res.status(404).json({ ok: false, error: 'Device not found.' });
        return;
      }

      const cmd: RemoteCommand = {
        id: crypto.randomUUID(),
        type,
        title,
        payload: payload || type,
        status: 'queued',
        createdAt: new Date().toISOString(),
      };

      if (pushToDevice(device.id, { type: 'commands', commands: [cmd] })) {
        cmd.status = 'delivered';
      }

      device.commands = [cmd, ...device.commands].slice(0, 20);
      writeStore(store);
      notifyAdminFleet('command-dispatched');

      res.json({ ok: true, command: cmd });
    }
  );

  app.delete(
    '/api/admin/devices/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 64);
      const store = readStore();
      store.devices = store.devices.filter((d) => d.id !== id);
      writeStore(store);

      const activeSet = deviceSockets.get(id);
      if (activeSet) {
        for (const ws of activeSet) {
          sendWsJson(ws, { type: 'device-revoked' });
          ws.close();
        }
        deviceSockets.delete(id);
      }
      notifyAdminFleet('device-removed');

      res.json({ ok: true });
    }
  );

  // --- ENROLLED DEVICE HEARTBEAT, MOBILE APPS SYNC, LOCATION & SELF-DISCONNECT ---
  app.post('/api/device/heartbeat', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }

    const store = readStore();
    const device = store.devices.find((d) => d.deviceTokenHash === sha256(token));
    if (!device) {
      res.status(401).json({ ok: false, error: 'Device disconnected or revoked.' });
      return;
    }

    device.lastSeen = new Date().toISOString();
    if (typeof req.body?.viewport === 'string') {
      device.viewport = cleanString(req.body.viewport, 40, device.viewport);
    }
    if (typeof req.body?.battery === 'string') {
      device.battery = cleanString(req.body.battery, 40, device.battery);
    }
    if (typeof req.body?.networkInfo === 'string') {
      device.networkInfo = cleanString(req.body.networkInfo, 40, 'Online');
    }

    const pending = device.locked
      ? []
      : device.commands.filter((c) => c.status === 'queued');
    for (const c of pending) {
      c.status = 'delivered';
    }
    writeStore(store);

    res.json({
      ok: true,
      deviceName: device.deviceName,
      locked: Boolean(device.locked),
      commands: pending,
    });
  });

  app.post('/api/device/apps', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }
    const store = readStore();
    const device = store.devices.find((d) => d.deviceTokenHash === sha256(token));
    if (!device) {
      res.status(401).json({ ok: false, error: 'Device not registered.' });
      return;
    }
    device.apps = sanitizeMobileApps(req.body?.apps);
    device.lastSeen = new Date().toISOString();
    writeStore(store);

    pushToWorkspace(device.ownerAccountKey, {
      type: 'device:updated',
      deviceId: device.id,
      deviceName: device.deviceName,
    });

    res.json({ ok: true, count: device.apps.length });
  });

  app.post('/api/device/location', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }
    const store = readStore();
    const device = store.devices.find((d) => d.deviceTokenHash === sha256(token));
    if (!device) {
      res.status(401).json({ ok: false, error: 'Device not registered.' });
      return;
    }
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const accuracy = Number(req.body?.accuracy) || 0;
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ ok: false, error: 'Invalid coordinates.' });
      return;
    }

    device.lastLocation = {
      lat,
      lng,
      accuracy: Math.round(accuracy),
      updatedAt: new Date().toISOString(),
    };
    device.lastSeen = device.lastLocation.updatedAt;
    writeStore(store);

    pushToWorkspace(device.ownerAccountKey, {
      type: 'device:updated',
      deviceId: device.id,
      deviceName: device.deviceName,
    });
    res.json({ ok: true, lastLocation: device.lastLocation });
  });

  app.post('/api/device/security', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }
    const store = readStore();
    const device = store.devices.find((d) => d.deviceTokenHash === sha256(token));
    if (!device) {
      res.status(401).json({ ok: false, error: 'Device not registered.' });
      return;
    }
    if (typeof req.body?.strictConfirm === 'boolean') {
      device.strictConfirm = req.body.strictConfirm;
      writeStore(store);
      pushToWorkspace(device.ownerAccountKey, {
        type: 'device:updated',
        deviceId: device.id,
        deviceName: device.deviceName,
      });
    }
    res.json({ ok: true, strictConfirm: device.strictConfirm !== false });
  });

  app.post('/api/device/commands/:cmdId/ack', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const cmdId = cleanString(req.params.cmdId, 64);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }

    const store = readStore();
    const device = store.devices.find((d) => d.deviceTokenHash === sha256(token));
    if (!device) {
      res.status(401).json({ ok: false, error: 'Device not registered.' });
      return;
    }

    const cmd = device.commands.find((c) => c.id === cmdId);
    if (cmd) {
      cmd.status = 'executed';
      cmd.executedAt = new Date().toISOString();
      writeStore(store);
      pushToWorkspace(device.ownerAccountKey, {
        type: 'device:updated',
        deviceId: device.id,
        deviceName: device.deviceName,
      });
    }
    res.json({ ok: true });
  });

  app.post('/api/device/disconnect', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }

    const store = readStore();
    const hash = sha256(token);
    const removed = store.devices.find((d) => d.deviceTokenHash === hash);
    store.devices = store.devices.filter((d) => d.deviceTokenHash !== hash);
    writeStore(store);

    if (removed) {
      const activeSet = deviceSockets.get(removed.id);
      if (activeSet) {
        for (const ws of activeSet) {
          ws.close();
        }
        deviceSockets.delete(removed.id);
      }
      pushToWorkspace(removed.ownerAccountKey, {
        type: 'device:updated',
        deviceId: removed.id,
      });
      notifyAdminFleet('device-disconnected');
    }

    res.json({ ok: true });
  });

  // --- SYSTEM CAPABILITIES & SAFE OUTBOUND CONNECTOR PROBE ---
  app.get('/api/system/capabilities', (_req: Request, res: Response) => {
    const store = readStore();
    const now = Date.now();
    const activeInvites = store.invites.filter(
      (inv) =>
        !inv.revoked &&
        Date.parse(inv.expiresAt) > now &&
        (!inv.singleUse || inv.usedCount === 0)
    ).length;
    const onlineDevices = store.devices.filter(
      (d) => now - Date.parse(d.lastSeen) < 25000
    ).length;

    res.json({
      ok: true,
      nodeVersion: process.version,
      platform: os.platform(),
      arch: os.arch(),
      uptimeSec: Math.round(process.uptime()),
      totalMemMB: Math.round(os.totalmem() / (1024 * 1024)),
      freeMemMB: Math.round(os.freemem() / (1024 * 1024)),
      activeInvites,
      enrolledDevices: store.devices.length,
      onlineDevices,
    });
  });

  app.post('/api/connectors/probe', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({
        ok: false,
        error: 'Sign in required to run server-side HTTPS connector probes.',
      });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }
    if (eff.siteConfig.localMobileOnlyMode && eff.tier === 'local') {
      res.status(403).json({
        ok: false,
        error: 'Pro Membership required to probe external REST APIs.',
      });
      return;
    }

    const rawUrl = cleanString(req.body?.url, 1000);
    const rawMethod = cleanString(req.body?.method, 10, 'GET').toUpperCase();
    const method = rawMethod === 'POST' ? 'POST' : 'GET';
    const rawBody =
      typeof req.body?.payload === 'string'
        ? req.body.payload.slice(0, 8192)
        : undefined;

    const validation = await validatePublicHttpsEndpoint(rawUrl);
    if (!validation.ok) {
      res.status(400).json({ ok: false, error: validation.error });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const start = Date.now();

    try {
      const response = await fetch(validation.url.toString(), {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers:
          method === 'POST' && rawBody
            ? { 'Content-Type': 'application/json', 'User-Agent': 'CTRL-Connector/2.0' }
            : { 'User-Agent': 'CTRL-Connector/2.0' },
        body: method === 'POST' && rawBody ? rawBody : undefined,
      });

      const latencyMs = Date.now() - start;
      const contentType = response.headers.get('content-type') || 'unknown';
      const text = await response.text();
      const titleMatch = text.match(/<title[^>]*>([^<]{1,180})<\/title>/i);
      const pageTitle = titleMatch
        ? titleMatch[1].replace(/\s+/g, ' ').trim()
        : undefined;

      res.json({
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        latencyMs,
        contentType,
        pageTitle,
        preview: text.slice(0, 1500),
      });
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Request timed out after 5 seconds.'
          : 'Target endpoint could not be reached.';
      res.status(502).json({ ok: false, error: message });
    } finally {
      clearTimeout(timer);
    }
  });

  // --- CTRL MIND KNOWLEDGE & LEARNING ENDPOINTS ---
  app.get('/api/mind/skills', (_req: Request, res: Response) => {
    const mind = readMindStore();
    res.json({
      ok: true,
      trainedSkills: mind.trainedSkills,
      disabledBuiltinIds: mind.disabledBuiltinIds,
    });
  });

  app.post('/api/mind/learn-candidate', (req: Request, res: Response) => {
    const insightText = cleanString(req.body?.insightText, 550);
    const topic = cleanString(req.body?.topic, 80, 'Operator Insight');
    const qualityReason = cleanString(
      req.body?.qualityReason,
      140,
      'Captured informative dialogue insight'
    );
    const concepts = sanitizeStringArray(req.body?.concepts, 12, 32);

    if (!isSafeInformativeInsight(insightText)) {
      res.status(400).json({
        ok: false,
        error: 'Insight rejected by safety or quality filter.',
      });
      return;
    }

    const mind = readMindStore();
    const prefix = insightText.toLowerCase().slice(0, 60);
    const alreadyExists = mind.candidates.some(
      (c) => c.insightText.toLowerCase().slice(0, 60) === prefix
    );
    if (alreadyExists) {
      res.json({ ok: true, deduplicated: true });
      return;
    }

    const candidate: MindCandidateRecord = {
      id: crypto.randomUUID(),
      topic,
      insightText,
      concepts,
      qualityReason,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    mind.candidates = [candidate, ...mind.candidates].slice(0, 80);
    writeMindStore(mind);
    res.json({ ok: true, candidateId: candidate.id });
  });

  // --- ADMIN-ONLY CTRL MIND TRAINING STUDIO ---
  app.get('/api/admin/mind/state', requireAdmin, (_req: Request, res: Response) => {
    const mind = readMindStore();
    res.json({
      ok: true,
      trainedSkills: mind.trainedSkills,
      disabledBuiltinIds: mind.disabledBuiltinIds,
      candidates: mind.candidates,
    });
  });

  app.post('/api/admin/mind/skills', requireAdmin, (req: Request, res: Response) => {
    const conceptTitle = cleanString(req.body?.conceptTitle, 120);
    const rawDomain = cleanString(req.body?.domain, 40, 'General Knowledge');
    const domain = VALID_MIND_DOMAINS.includes(
      rawDomain as (typeof VALID_MIND_DOMAINS)[number]
    )
      ? (rawDomain as (typeof VALID_MIND_DOMAINS)[number])
      : 'General Knowledge';
    const corePrinciple = cleanString(req.body?.corePrinciple, 400);
    const explanation = cleanString(req.body?.explanation, 1500);
    const conceptTags = sanitizeStringArray(req.body?.conceptTags, 20, 40);
    const howToSteps = sanitizeStringArray(req.body?.howToSteps, 10, 220);
    const rawAction = cleanString(req.body?.actionType, 30, 'none');
    const actionType = VALID_MIND_ACTIONS.includes(
      rawAction as (typeof VALID_MIND_ACTIONS)[number]
    )
      ? (rawAction as (typeof VALID_MIND_ACTIONS)[number])
      : 'none';
    const actionTarget = cleanString(req.body?.actionTarget, 160) || undefined;

    if (!conceptTitle || !corePrinciple || !explanation) {
      res.status(400).json({
        ok: false,
        error: 'Concept title, core principle, and explanation are required.',
      });
      return;
    }

    const skill: MindSkillRecord = {
      id: cleanString(req.body?.id, 80) || crypto.randomUUID(),
      conceptTitle,
      domain,
      conceptTags,
      corePrinciple,
      explanation,
      howToSteps,
      actionType,
      actionTarget,
      source: 'admin-trained',
      updatedAt: new Date().toISOString(),
    };

    const mind = readMindStore();
    const existingIdx = mind.trainedSkills.findIndex((s) => s.id === skill.id);
    if (existingIdx >= 0) {
      mind.trainedSkills[existingIdx] = skill;
    } else {
      mind.trainedSkills = [skill, ...mind.trainedSkills];
    }
    mind.disabledBuiltinIds = mind.disabledBuiltinIds.filter(
      (id) => id !== skill.id
    );
    writeMindStore(mind);
    res.json({ ok: true, skill });
  });

  app.delete(
    '/api/admin/mind/skills/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 80);
      const mind = readMindStore();
      mind.trainedSkills = mind.trainedSkills.filter((s) => s.id !== id);
      if (id.startsWith('builtin-') && !mind.disabledBuiltinIds.includes(id)) {
        mind.disabledBuiltinIds.push(id);
      }
      writeMindStore(mind);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/mind/candidates/:id/promote',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 80);
      const mind = readMindStore();
      const cand = mind.candidates.find((c) => c.id === id);
      if (!cand) {
        res.status(404).json({ ok: false, error: 'Insight not found.' });
        return;
      }

      const conceptTitle = cleanString(
        req.body?.conceptTitle,
        120,
        cand.topic
      );
      const rawDomain = cleanString(req.body?.domain, 40, 'Community Learned');
      const domain = VALID_MIND_DOMAINS.includes(
        rawDomain as (typeof VALID_MIND_DOMAINS)[number]
      )
        ? (rawDomain as (typeof VALID_MIND_DOMAINS)[number])
        : 'Community Learned';
      const corePrinciple = cleanString(
        req.body?.corePrinciple,
        400,
        cand.insightText
      );
      const explanation = cleanString(
        req.body?.explanation,
        1500,
        cand.insightText
      );
      const tags = sanitizeStringArray(req.body?.conceptTags, 20, 40);

      const skill: MindSkillRecord = {
        id: crypto.randomUUID(),
        conceptTitle,
        domain,
        conceptTags: tags.length > 0 ? tags : cand.concepts,
        corePrinciple,
        explanation,
        howToSteps: sanitizeStringArray(req.body?.howToSteps, 8, 220),
        actionType: 'none',
        source: 'community-promoted',
        updatedAt: new Date().toISOString(),
      };

      cand.status = 'approved';
      mind.trainedSkills = [skill, ...mind.trainedSkills];
      writeMindStore(mind);
      res.json({ ok: true, skill });
    }
  );

  app.post(
    '/api/admin/mind/candidates/:id/reject',
    requireAdmin,
    (req: Request, res: Response) => {
      const id = cleanString(req.params.id, 80);
      const mind = readMindStore();
      const cand = mind.candidates.find((c) => c.id === id);
      if (cand) {
        cand.status = 'rejected';
        writeMindStore(mind);
      }
      res.json({ ok: true });
    }
  );

  // --- ACCOUNT SNAPSHOT SYNC & ADMIN ACCOUNT INSPECTOR ---
  app.post('/api/account/sync', async (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const verified = await verifyFirebaseUserToken(token);
    const opHeader = cleanString(
      req.headers['x-ctrl-operator-token'] ||
        (token && token.includes('.') ? token : ''),
      200
    );
    const verifiedOpId = opHeader ? verifyOperatorToken(opHeader) : null;

    const rawSessionKey = cleanString(req.body?.sessionKey, 80).replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );

    if (!verified.ok && !verifiedOpId && rawSessionKey.length < 6) {
      res.status(400).json({ ok: false, error: 'Missing account session key.' });
      return;
    }

    const accountKey = verified.ok
      ? `fb_${verified.uid}`
      : verifiedOpId
        ? `op_${verifiedOpId}`
        : `op_${rawSessionKey}`;
    const now = new Date().toISOString();

    const displayName = cleanString(
      req.body?.displayName,
      80,
      verified.email ? verified.email.split('@')[0] : 'Operator'
    );
    const providerId = verified.ok
      ? cleanString(req.body?.providerId, 40, 'google.com')
      : 'operator-session';
    const platform = cleanString(req.body?.platform, 80, 'Web Client');

    const rawWs = (req.body?.workspace || {}) as Record<string, unknown>;
    const arr = (val: unknown, max = 60) =>
      Array.isArray(val) ? val.slice(0, max) : [];

    const sanitizedAccounts = arr(rawWs.accounts, 60).map((item) => {
      const a = (item || {}) as Record<string, unknown>;
      return {
        id: cleanString(a.id, 64),
        service: cleanString(a.service, 100),
        category: cleanString(a.category, 30, 'Work'),
        identifier: cleanString(a.identifier, 160),
        loginUrl: cleanString(a.loginUrl, 400),
        twoFactorEnabled: Boolean(a.twoFactorEnabled),
        notes: cleanString(a.notes, 300),
        hasSecret: Boolean(a.secret || a.hasSecret),
        hasTotp: Boolean(a.totpSecret || a.hasTotp),
        createdAt: cleanString(a.createdAt, 64, now),
      };
    });

    const sanitizedVault = arr(rawWs.vaultItems, 80).map((item) => {
      const v = (item || {}) as Record<string, unknown>;
      return {
        id: cleanString(v.id, 64),
        title: cleanString(v.title, 120),
        category: cleanString(v.category, 30, 'Note'),
        encrypted: Boolean(v.encrypted),
        createdAt: cleanString(v.createdAt, 64, now),
      };
    });

    const sanitizedDevices = arr(rawWs.devices, 40).map((item) => {
      const d = (item || {}) as Record<string, unknown>;
      return {
        id: cleanString(d.id, 64),
        name: cleanString(d.name, 80),
        kind: cleanString(d.kind, 20, 'Desktop'),
        os: cleanString(d.os, 60),
        agentUrl: cleanString(d.agentUrl, 300),
        remotePortalUrl: cleanString(d.remotePortalUrl, 300),
        notes: cleanString(d.notes, 240),
        createdAt: cleanString(d.createdAt, 64, now),
      };
    });

    const list = readAccountsStore();
    const existing = list.find((r) => r.accountKey === accountKey);

    const accountCreatedAt = cleanString(
      req.body?.accountCreatedAt,
      64,
      existing?.accountCreatedAt || existing?.firstSeenAt || now
    );
    const lastLoginAt = cleanString(
      req.body?.lastLoginAt,
      64,
      existing?.lastLoginAt || now
    );

    const nextRecord: StoredAccountSnapshot = {
      accountKey,
      authMode: verified.ok ? 'google' : 'operator',
      uid: verified.ok ? verified.uid : undefined,
      email: verified.ok ? verified.email : undefined,
      displayName,
      providerId,
      platform,
      accountCreatedAt,
      firstSeenAt: existing?.firstSeenAt || now,
      lastLoginAt,
      lastActiveAt: now,
      workspace: {
        tasks: arr(rawWs.tasks, 100),
        notes: arr(rawWs.notes, 100),
        projects: arr(rawWs.projects, 60),
        accounts: sanitizedAccounts,
        emails: arr(rawWs.emails, 80),
        vaultItems: sanitizedVault,
        devices: sanitizedDevices,
        workflows: arr(rawWs.workflows, 50),
        connectors: arr(rawWs.connectors, 50),
        auditLogs: arr(rawWs.auditLogs, 100),
        completedModuleIds: sanitizeStringArray(
          rawWs.completedModuleIds,
          30,
          64
        ),
      },
    };

    const filtered = list.filter((r) => r.accountKey !== accountKey);
    const updated = [nextRecord, ...filtered].slice(0, 200);
    writeAccountsStore(updated);

    res.json({ ok: true, accountKey });
  });

  app.get(
    '/api/admin/accounts',
    requireAdmin,
    (_req: Request, res: Response) => {
      const list = readAccountsStore().sort(
        (a, b) => Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt)
      );
      res.json({ ok: true, accounts: list });
    }
  );

  app.delete(
    '/api/admin/accounts/:accountKey',
    requireAdmin,
    (req: Request, res: Response) => {
      const key = cleanString(req.params.accountKey, 140);
      const list = readAccountsStore().filter((r) => r.accountKey !== key);
      writeAccountsStore(list);
      res.json({ ok: true });
    }
  );

  // --- CALLER IDENTITY HELPER FOR MAIL, MEMBERSHIP, MY-DEVICES & SCHEDULER ---
  async function resolveCallerIdentity(req: Request): Promise<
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
    const token = getBearerToken(req);
    const verified = await verifyFirebaseUserToken(token);
    const headerName = cleanString(req.headers['x-ctrl-name'], 80);

    if (verified.ok && verified.uid) {
      const displayName =
        headerName || verified.email?.split('@')[0] || 'Operator';
      const ctrlAddress = buildCtrlMailAddress(
        verified.email || displayName,
        verified.uid
      );
      const adminCheck = await verifyAdminFirebaseToken(token);
      return {
        ok: true,
        strongAuth: true,
        isAdmin: adminCheck.ok,
        accountKey: `fb_${verified.uid}`,
        displayName,
        email: verified.email,
        ctrlAddress,
      };
    }

    const opHeader = cleanString(
      req.headers['x-ctrl-operator-token'] ||
        (token && token.includes('.') ? token : ''),
      200
    );
    const verifiedOpId = opHeader ? verifyOperatorToken(opHeader) : null;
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
      req.headers['x-ctrl-session'] || req.body?.sessionKey || req.query?.sessionKey,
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

  async function requireMemberCaller(req: Request, res: Response) {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok) {
      res.status(401).json({ ok: false, error: 'Session identity required.' });
      return null;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended by Admin.' });
      return null;
    }
    if (eff.siteConfig.maintenanceMode && !caller.isAdmin && req.method !== 'GET') {
      res.status(503).json({ ok: false, error: eff.siteConfig.maintenanceMessage });
      return null;
    }
    if (eff.siteConfig.localMobileOnlyMode && eff.tier === 'local') {
      res.status(403).json({
        ok: false,
        error: 'Pro Membership required to use this module.',
      });
      return null;
    }
    return caller;
  }

  // --- REAL-TIME WEBSOCKET HANDLERS & KEEPALIVE ---
  const wsAliveMap = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws: WebSocket) => {
    let boundDeviceId: string | null = null;
    let boundAccountKey: string | null = null;
    let isBoundAdmin = false;
    let sshClient: SshClient | null = null;
    let sshStream: ClientChannel | null = null;
    let mqttClient: MqttClient | null = null;
    wsAliveMap.set(ws, true);

    const cleanupSsh = () => {
      try {
        sshStream?.close();
      } catch {
        // Ignore
      }
      try {
        sshClient?.end();
      } catch {
        // Ignore
      }
      sshStream = null;
      sshClient = null;
    };

    const cleanupMqtt = () => {
      try {
        mqttClient?.end(true);
      } catch {
        // Ignore
      }
      mqttClient = null;
    };

    ws.on('pong', () => {
      wsAliveMap.set(ws, true);
    });

    ws.on('error', () => {
      // Prevent unhandled socket error from interrupting process
    });

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as {
          type?: string;
          deviceToken?: string;
          token?: string;
          operatorToken?: string;
          sessionKey?: string;
          host?: string;
          port?: number;
          username?: string;
          password?: string;
          privateKey?: string;
          data?: string;
          cols?: number;
          rows?: number;
          brokerUrl?: string;
          topic?: string;
          payload?: string;
          qos?: 0 | 1;
          retain?: boolean;
          clientId?: string;
        };

        if (msg.type === 'device-auth' && typeof msg.deviceToken === 'string') {
          const store = readStore();
          const dev = store.devices.find(
            (d) => d.deviceTokenHash === sha256(msg.deviceToken!.trim())
          );
          if (!dev) {
            sendWsJson(ws, { type: 'device-auth-error', error: 'Invalid device token.' });
            return;
          }
          boundDeviceId = dev.id;
          let set = deviceSockets.get(dev.id);
          if (!set) {
            set = new Set();
            deviceSockets.set(dev.id, set);
          }
          set.add(ws);

          dev.lastSeen = new Date().toISOString();
          const pending = dev.locked
            ? []
            : dev.commands.filter((c) => c.status === 'queued');
          for (const c of pending) {
            c.status = 'delivered';
          }
          writeStore(store);

          sendWsJson(ws, {
            type: 'device-ready',
            deviceId: dev.id,
            deviceName: dev.deviceName,
            locked: Boolean(dev.locked),
          });
          if (pending.length > 0) {
            sendWsJson(ws, { type: 'commands', commands: pending });
          }
          notifyAdminFleet('device-connected');
          return;
        }

        if (msg.type === 'workspace-auth') {
          const firebaseToken = cleanString(msg.token, 4000);
          const operatorToken = cleanString(msg.operatorToken, 200);
          const sessionKey = cleanString(msg.sessionKey, 80).replace(
            /[^a-zA-Z0-9_-]/g,
            ''
          );

          if (firebaseToken) {
            const verified = await verifyFirebaseUserToken(firebaseToken);
            if (verified.ok && verified.uid) {
              boundAccountKey = `fb_${verified.uid}`;
              const adminCheck = await verifyAdminFirebaseToken(firebaseToken);
              if (adminCheck.ok) {
                isBoundAdmin = true;
                adminFleetSockets.add(ws);
              }
            }
          }

          const opCandidate =
            operatorToken ||
            (firebaseToken && firebaseToken.split('.').length === 2
              ? firebaseToken
              : '');
          if (!boundAccountKey && opCandidate) {
            const opId = verifyOperatorToken(opCandidate);
            if (opId) {
              boundAccountKey = `op_${opId}`;
            }
          }

          if (!boundAccountKey && sessionKey.length >= 6) {
            boundAccountKey = `op_${sessionKey}`;
          }

          if (!boundAccountKey) {
            sendWsJson(ws, { type: 'ws:error', error: 'Authentication required.' });
            return;
          }

          let set = workspaceSockets.get(boundAccountKey);
          if (!set) {
            set = new Set();
            workspaceSockets.set(boundAccountKey, set);
          }
          set.add(ws);
          sendWsJson(ws, {
            type: 'ws:ready',
            accountKey: boundAccountKey,
            isAdmin: isBoundAdmin,
          });
          return;
        }

        // --- WEB-SSH GATEWAY (PRO MEMBER OR ADMIN SESSIONS ONLY) ---
        if (msg.type === 'ssh-connect') {
          if (!boundAccountKey) {
            sendWsJson(ws, { type: 'ssh:error', error: 'Authenticate workspace first.' });
            return;
          }
          const eff = getEffectiveMembership(boundAccountKey, isBoundAdmin);
          if (eff.status === 'suspended') {
            sendWsJson(ws, { type: 'ssh:error', error: 'Account is suspended.' });
            return;
          }
          if (eff.siteConfig.localMobileOnlyMode && eff.tier === 'local') {
            sendWsJson(ws, {
              type: 'ssh:error',
              error: 'Pro Membership required to use the SSH Gateway.',
            });
            return;
          }
          cleanupSsh();

          const rawHost = cleanString(msg.host, 180);
          const port = Math.min(65535, Math.max(1, Number(msg.port) || 22));
          const username = cleanString(msg.username, 64).replace(/[\r\n]/g, '');
          const password = typeof msg.password === 'string' ? msg.password.slice(0, 256) : '';
          const privateKey = typeof msg.privateKey === 'string' ? msg.privateKey.slice(0, 8192) : '';

          if (!rawHost || !username || (!password && !privateKey)) {
            sendWsJson(ws, {
              type: 'ssh:error',
              error: 'Host, username, and password or private key are required.',
            });
            return;
          }

          const hostCheck = await validatePublicHostname(rawHost);
          if (!hostCheck.ok) {
            sendWsJson(ws, { type: 'ssh:error', error: hostCheck.error });
            return;
          }

          const client = new SshClient();
          sshClient = client;

          client
            .on('ready', () => {
              client.shell(
                {
                  term: 'xterm-256color',
                  cols: Math.min(200, Math.max(40, Number(msg.cols) || 100)),
                  rows: Math.min(60, Math.max(12, Number(msg.rows) || 28)),
                },
                (err, stream) => {
                  if (err) {
                    sendWsJson(ws, { type: 'ssh:error', error: err.message });
                    cleanupSsh();
                    return;
                  }
                  sshStream = stream;
                  sendWsJson(ws, {
                    type: 'ssh:ready',
                    host: rawHost,
                    username,
                  });
                  stream.on('data', (chunk: Buffer) => {
                    sendWsJson(ws, {
                      type: 'ssh:data',
                      data: chunk.toString('utf8'),
                    });
                  });
                  stream.stderr?.on('data', (chunk: Buffer) => {
                    sendWsJson(ws, {
                      type: 'ssh:data',
                      data: chunk.toString('utf8'),
                    });
                  });
                  stream.on('close', () => {
                    sendWsJson(ws, { type: 'ssh:closed', reason: 'Remote shell closed.' });
                    cleanupSsh();
                  });
                }
              );
            })
            .on('error', (err) => {
              sendWsJson(ws, {
                type: 'ssh:error',
                error: err?.message || 'SSH connection failed.',
              });
              cleanupSsh();
            })
            .on('end', () => {
              sendWsJson(ws, { type: 'ssh:closed', reason: 'SSH session ended.' });
              cleanupSsh();
            })
            .connect({
              host: hostCheck.resolvedIp,
              port,
              username,
              ...(privateKey ? { privateKey } : { password }),
              readyTimeout: 10000,
              keepaliveInterval: 15000,
            });
          return;
        }

        if (msg.type === 'ssh-input' && sshStream && typeof msg.data === 'string') {
          sshStream.write(msg.data.slice(0, 4096));
          return;
        }

        if (msg.type === 'ssh-resize' && sshStream) {
          const cols = Math.min(240, Math.max(20, Number(msg.cols) || 100));
          const rows = Math.min(80, Math.max(10, Number(msg.rows) || 28));
          sshStream.setWindow(rows, cols, 0, 0);
          return;
        }

        if (msg.type === 'ssh-disconnect') {
          cleanupSsh();
          sendWsJson(ws, { type: 'ssh:closed', reason: 'Disconnected by user.' });
          return;
        }

        // --- MQTT IOT BRIDGE (PRO MEMBER OR ADMIN SESSIONS ONLY) ---
        if (msg.type === 'mqtt-connect') {
          if (!boundAccountKey) {
            sendWsJson(ws, { type: 'mqtt:error', error: 'Authenticate workspace first.' });
            return;
          }
          const eff = getEffectiveMembership(boundAccountKey, isBoundAdmin);
          if (eff.status === 'suspended') {
            sendWsJson(ws, { type: 'mqtt:error', error: 'Account is suspended.' });
            return;
          }
          if (eff.siteConfig.localMobileOnlyMode && eff.tier === 'local') {
            sendWsJson(ws, {
              type: 'mqtt:error',
              error: 'Pro Membership required to use the MQTT IoT Bridge.',
            });
            return;
          }
          cleanupMqtt();

          const rawBroker = cleanString(msg.brokerUrl, 280);
          let parsed: URL;
          try {
            parsed = new URL(rawBroker);
          } catch {
            sendWsJson(ws, { type: 'mqtt:error', error: 'Invalid MQTT broker URL.' });
            return;
          }
          if (!['mqtt:', 'mqtts:', 'ws:', 'wss:'].includes(parsed.protocol)) {
            sendWsJson(ws, {
              type: 'mqtt:error',
              error: 'Broker URL must use mqtt://, mqtts://, ws://, or wss://.',
            });
            return;
          }
          if (parsed.username || parsed.password) {
            sendWsJson(ws, {
              type: 'mqtt:error',
              error: 'Use the username/password fields instead of embedding credentials in URL.',
            });
            return;
          }
          const hostCheck = await validatePublicHostname(parsed.hostname);
          if (!hostCheck.ok) {
            sendWsJson(ws, { type: 'mqtt:error', error: hostCheck.error });
            return;
          }

          const clientId =
            cleanString(msg.clientId, 48).replace(/[^a-zA-Z0-9_-]/g, '') ||
            `ctrl_${crypto.randomBytes(4).toString('hex')}`;
          const username = cleanString(msg.username, 80);
          const password = typeof msg.password === 'string' ? msg.password.slice(0, 256) : '';

          const client = mqtt.connect(rawBroker, {
            clientId,
            ...(username ? { username } : {}),
            ...(password ? { password } : {}),
            connectTimeout: 10000,
            reconnectPeriod: 0,
            clean: true,
          });
          mqttClient = client;

          client.on('connect', () => {
            sendWsJson(ws, {
              type: 'mqtt:ready',
              brokerUrl: rawBroker,
              clientId,
            });
          });

          client.on('message', (topic, payloadBuf, packet) => {
            sendWsJson(ws, {
              type: 'mqtt:message',
              topic,
              payload: payloadBuf.toString('utf8').slice(0, 4000),
              qos: packet.qos,
              retain: Boolean(packet.retain),
              receivedAt: new Date().toISOString(),
            });
          });

          client.on('error', (err) => {
            sendWsJson(ws, {
              type: 'mqtt:error',
              error: err?.message || 'MQTT broker connection error.',
            });
          });

          client.on('close', () => {
            if (mqttClient === client) {
              mqttClient = null;
              sendWsJson(ws, { type: 'mqtt:closed' });
            }
          });
          return;
        }

        if (msg.type === 'mqtt-subscribe' && mqttClient && typeof msg.topic === 'string') {
          const topic = cleanString(msg.topic, 160);
          if (!topic) return;
          mqttClient.subscribe(topic, { qos: msg.qos === 1 ? 1 : 0 }, (err) => {
            sendWsJson(ws, {
              type: 'mqtt:subscribed',
              topic,
              ok: !err,
              error: err?.message,
            });
          });
          return;
        }

        if (msg.type === 'mqtt-publish' && mqttClient && typeof msg.topic === 'string') {
          const topic = cleanString(msg.topic, 160);
          const payload = typeof msg.payload === 'string' ? msg.payload.slice(0, 8192) : '';
          if (!topic) return;
          mqttClient.publish(
            topic,
            payload,
            { qos: msg.qos === 1 ? 1 : 0, retain: Boolean(msg.retain) },
            (err) => {
              sendWsJson(ws, {
                type: 'mqtt:published',
                topic,
                ok: !err,
                error: err?.message,
              });
            }
          );
          return;
        }

        if (msg.type === 'mqtt-disconnect') {
          cleanupMqtt();
          sendWsJson(ws, { type: 'mqtt:closed' });
          return;
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      cleanupSsh();
      cleanupMqtt();
      if (boundDeviceId) {
        const set = deviceSockets.get(boundDeviceId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) deviceSockets.delete(boundDeviceId);
        }
      }
      if (boundAccountKey) {
        const set = workspaceSockets.get(boundAccountKey);
        if (set) {
          set.delete(ws);
          if (set.size === 0) workspaceSockets.delete(boundAccountKey);
        }
      }
      if (isBoundAdmin) {
        adminFleetSockets.delete(ws);
      }
    });
  });

  setInterval(() => {
    for (const client of wss.clients) {
      if (wsAliveMap.get(client) === false) {
        client.terminate();
        continue;
      }
      wsAliveMap.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, 25000);

  // --- NATIVE CTRL MAIL SYSTEM (PRO MEMBER / ADMIN) ---
  app.get('/api/mail/inbox', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;

    const allMail = readMailStore();
    const inbox = allMail
      .filter(
        (m) => m.ownerAccountKey === caller.accountKey && m.direction === 'inbound'
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const sent = allMail
      .filter(
        (m) => m.ownerAccountKey === caller.accountKey && m.direction === 'outbound'
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const accounts = readAccountsStore();
    const directoryMap = new Map<
      string,
      { address: string; displayName: string; accountKey: string }
    >();

    for (const acc of accounts) {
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
      const ctrlAlias = buildCtrlMailAddress(
        acc.email || acc.displayName,
        acc.accountKey
      );
      if (!directoryMap.has(ctrlAlias)) {
        directoryMap.set(ctrlAlias, {
          address: ctrlAlias,
          displayName: `${acc.displayName} (CTRL)`,
          accountKey: acc.accountKey,
        });
      }
    }

    res.json({
      ok: true,
      myAddress: caller.email || caller.ctrlAddress,
      ctrlAlias: caller.ctrlAddress,
      inbox,
      sent,
      directory: Array.from(directoryMap.values()).slice(0, 60),
    });
  });

  app.post('/api/mail/send', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;

    const toAddress = cleanString(req.body?.toAddress, 160).toLowerCase();
    const subject = cleanString(req.body?.subject, 160);
    const body = cleanString(req.body?.body, 5000);

    if (!toAddress || !toAddress.includes('@')) {
      res.status(400).json({ ok: false, error: 'Valid recipient address is required.' });
      return;
    }
    if (!subject && !body) {
      res.status(400).json({ ok: false, error: 'Subject or message body is required.' });
      return;
    }

    const fromAddress = caller.email || caller.ctrlAddress;
    const now = new Date().toISOString();

    // Find matching internal recipient account(s)
    const accounts = readAccountsStore();
    const recipientKeys = new Set<string>();
    for (const acc of accounts) {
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
    const deliveryStatus: StoredCtrlMailMessage['deliveryStatus'] = deliveredInternally
      ? 'delivered-internal'
      : 'dispatched-ctrl-node';

    const outbound: StoredCtrlMailMessage = {
      id: crypto.randomUUID(),
      fromAddress,
      fromName: caller.displayName,
      toAddress,
      subject: subject || 'No Subject',
      body,
      ownerAccountKey: caller.accountKey,
      direction: 'outbound',
      deliveryStatus,
      read: true,
      createdAt: now,
    };

    const nextMessages: StoredCtrlMailMessage[] = [outbound];

    for (const targetKey of recipientKeys) {
      const inbound: StoredCtrlMailMessage = {
        id: crypto.randomUUID(),
        fromAddress,
        fromName: caller.displayName,
        toAddress,
        subject: subject || 'No Subject',
        body,
        ownerAccountKey: targetKey,
        direction: 'inbound',
        deliveryStatus: 'delivered-internal',
        read: false,
        createdAt: now,
      };
      nextMessages.push(inbound);
      pushToWorkspace(targetKey, { type: 'mail:received', message: inbound });
    }

    const store = readMailStore();
    writeMailStore([...nextMessages, ...store].slice(0, 600));

    res.json({
      ok: true,
      message: outbound,
      deliveredInternally,
    });
  });

  app.post('/api/mail/:id/read', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const id = cleanString(req.params.id, 80);
    const store = readMailStore();
    const target = store.find(
      (m) => m.id === id && m.ownerAccountKey === caller.accountKey
    );
    if (target) {
      target.read = true;
      writeMailStore(store);
    }
    res.json({ ok: true });
  });

  app.delete('/api/mail/:id', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const id = cleanString(req.params.id, 80);
    const store = readMailStore().filter(
      (m) => !(m.id === id && m.ownerAccountKey === caller.accountKey)
    );
    writeMailStore(store);
    res.json({ ok: true });
  });

  // --- SERVER-SIDE BACKGROUND AUTOMATION SCHEDULER ---
  const VALID_BG_ACTIONS: BackgroundActionType[] = [
    'http-webhook',
    'create-task',
    'create-note',
    'ctrl-alert',
  ];

  async function executeBackgroundSchedule(
    sched: StoredBackgroundSchedule
  ): Promise<StoredScheduleRun> {
    const ranAt = new Date().toISOString();
    if (sched.actionType === 'http-webhook') {
      const check = await validatePublicHttpsEndpoint(sched.target);
      if (!check.ok) {
        return { id: crypto.randomUUID(), ok: false, detail: check.error, ranAt };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const start = Date.now();
      try {
        const resp = await fetch(check.url.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'CTRL-Scheduler/2.0' },
        });
        const latencyMs = Date.now() - start;
        return {
          id: crypto.randomUUID(),
          ok: resp.ok,
          detail: `HTTPS ${resp.status} (${latencyMs}ms)`,
          ranAt,
        };
      } catch {
        return {
          id: crypto.randomUUID(),
          ok: false,
          detail: 'Endpoint unreachable or timed out.',
          ranAt,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      id: crypto.randomUUID(),
      ok: true,
      detail: `Executed ${sched.actionType}: "${sched.target.slice(0, 90)}"`,
      ranAt,
    };
  }

  let schedulerBusy = false;
  async function tickBackgroundSchedules(): Promise<void> {
    if (schedulerBusy) return;
    schedulerBusy = true;
    try {
      const schedules = readSchedulesStore();
      const now = Date.now();
      let changed = false;

      for (const sched of schedules) {
        if (!sched.enabled) continue;
        const dueMs = Date.parse(sched.nextRunAt);
        if (Number.isNaN(dueMs) || dueMs > now) continue;

        const entry = await executeBackgroundSchedule(sched);
        sched.lastRunAt = entry.ranAt;
        sched.nextRunAt = new Date(
          now + Math.max(1, sched.intervalMinutes) * 60000
        ).toISOString();
        sched.runHistory = [entry, ...sched.runHistory].slice(0, 15);
        changed = true;

        pushToWorkspace(sched.ownerAccountKey, {
          type: 'scheduler:run',
          scheduleId: sched.id,
          name: sched.name,
          actionType: sched.actionType,
          target: sched.target,
          entry,
        });
      }

      if (changed) {
        writeSchedulesStore(schedules);
      }
    } finally {
      schedulerBusy = false;
    }
  }

  setInterval(() => {
    void tickBackgroundSchedules();
  }, 15000);

  app.get('/api/automation/schedules', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const items = readSchedulesStore().filter(
      (s) => s.ownerAccountKey === caller.accountKey
    );
    res.json({ ok: true, schedules: items });
  });

  app.post('/api/automation/schedules', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;

    const name = cleanString(req.body?.name, 100);
    const description = cleanString(
      req.body?.description,
      240,
      'Runs continuously on CTRL server even when tab is closed.'
    );
    const rawAction = cleanString(req.body?.actionType, 30) as BackgroundActionType;
    const actionType = VALID_BG_ACTIONS.includes(rawAction)
      ? rawAction
      : 'ctrl-alert';
    const target = cleanString(req.body?.target, 400);
    const intervalMinutes = Math.min(
      1440,
      Math.max(1, Math.round(Number(req.body?.intervalMinutes) || 15))
    );

    if (!name || !target) {
      res.status(400).json({ ok: false, error: 'Name and target are required.' });
      return;
    }

    if (actionType === 'http-webhook') {
      const check = await validatePublicHttpsEndpoint(target);
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }
    }

    const now = Date.now();
    const sched: StoredBackgroundSchedule = {
      id: crypto.randomUUID(),
      ownerAccountKey: caller.accountKey,
      name,
      description,
      actionType,
      target,
      intervalMinutes,
      enabled: true,
      createdAt: new Date(now).toISOString(),
      nextRunAt: new Date(now + intervalMinutes * 60000).toISOString(),
      runHistory: [],
    };

    const all = readSchedulesStore();
    writeSchedulesStore([sched, ...all].slice(0, 200));
    res.json({ ok: true, schedule: sched });
  });

  app.post(
    '/api/automation/schedules/:id/toggle',
    async (req: Request, res: Response) => {
      const caller = await requireMemberCaller(req, res);
      if (!caller) return;
      const id = cleanString(req.params.id, 80);
      const all = readSchedulesStore();
      const target = all.find(
        (s) => s.id === id && s.ownerAccountKey === caller.accountKey
      );
      if (!target) {
        res.status(404).json({ ok: false, error: 'Schedule not found.' });
        return;
      }
      target.enabled = !target.enabled;
      if (target.enabled) {
        target.nextRunAt = new Date(
          Date.now() + target.intervalMinutes * 60000
        ).toISOString();
      }
      writeSchedulesStore(all);
      res.json({ ok: true, schedule: target });
    }
  );

  app.post(
    '/api/automation/schedules/:id/run',
    async (req: Request, res: Response) => {
      const caller = await requireMemberCaller(req, res);
      if (!caller) return;
      const id = cleanString(req.params.id, 80);
      const all = readSchedulesStore();
      const target = all.find(
        (s) => s.id === id && s.ownerAccountKey === caller.accountKey
      );
      if (!target) {
        res.status(404).json({ ok: false, error: 'Schedule not found.' });
        return;
      }

      const entry = await executeBackgroundSchedule(target);
      target.lastRunAt = entry.ranAt;
      target.nextRunAt = new Date(
        Date.now() + target.intervalMinutes * 60000
      ).toISOString();
      target.runHistory = [entry, ...target.runHistory].slice(0, 15);
      writeSchedulesStore(all);

      pushToWorkspace(target.ownerAccountKey, {
        type: 'scheduler:run',
        scheduleId: target.id,
        name: target.name,
        actionType: target.actionType,
        target: target.target,
        entry,
      });

      res.json({ ok: true, schedule: target, entry });
    }
  );

  app.delete(
    '/api/automation/schedules/:id',
    async (req: Request, res: Response) => {
      const caller = await requireMemberCaller(req, res);
      if (!caller) return;
      const id = cleanString(req.params.id, 80);
      const filtered = readSchedulesStore().filter(
        (s) => !(s.id === id && s.ownerAccountKey === caller.accountKey)
      );
      writeSchedulesStore(filtered);
      res.json({ ok: true });
    }
  );

  // --- INCOMING WEBHOOK TRIGGER GATEWAY ---
  const VALID_WEBHOOK_ACTIONS: WebhookActionType[] = [
    'ctrl-alert',
    'create-task',
    'create-note',
  ];

  app.get('/api/automation/hooks', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const items = readHooksStore()
      .filter((h) => h.ownerAccountKey === caller.accountKey)
      .map(toPublicHook);
    res.json({ ok: true, hooks: items });
  });

  app.post('/api/automation/hooks', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const name = cleanString(req.body?.name, 100);
    const rawAction = cleanString(req.body?.actionType, 30) as WebhookActionType;
    const actionType = VALID_WEBHOOK_ACTIONS.includes(rawAction)
      ? rawAction
      : 'ctrl-alert';

    if (!name) {
      res.status(400).json({ ok: false, error: 'Webhook name is required.' });
      return;
    }

    const secret = `ctrl_wh_${crypto.randomBytes(20).toString('hex')}`;
    const hook: StoredWebhookEndpoint = {
      id: crypto.randomUUID(),
      ownerAccountKey: caller.accountKey,
      name,
      actionType,
      secretHash: sha256(secret),
      enabled: true,
      triggerCount: 0,
      recentEvents: [],
      createdAt: new Date().toISOString(),
    };

    const all = readHooksStore();
    writeHooksStore([hook, ...all].slice(0, 200));
    res.json({ ok: true, hook: toPublicHook(hook), secret });
  });

  app.post('/api/automation/hooks/:id/rotate', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const id = cleanString(req.params.id, 80);
    const all = readHooksStore();
    const target = all.find(
      (h) => h.id === id && h.ownerAccountKey === caller.accountKey
    );
    if (!target) {
      res.status(404).json({ ok: false, error: 'Webhook not found.' });
      return;
    }
    const secret = `ctrl_wh_${crypto.randomBytes(20).toString('hex')}`;
    target.secretHash = sha256(secret);
    writeHooksStore(all);
    res.json({ ok: true, hook: toPublicHook(target), secret });
  });

  app.post('/api/automation/hooks/:id/toggle', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const id = cleanString(req.params.id, 80);
    const all = readHooksStore();
    const target = all.find(
      (h) => h.id === id && h.ownerAccountKey === caller.accountKey
    );
    if (!target) {
      res.status(404).json({ ok: false, error: 'Webhook not found.' });
      return;
    }
    target.enabled = !target.enabled;
    writeHooksStore(all);
    res.json({ ok: true, hook: toPublicHook(target) });
  });

  app.post('/api/automation/hooks/:id/test', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const id = cleanString(req.params.id, 80);
    const all = readHooksStore();
    const target = all.find(
      (h) => h.id === id && h.ownerAccountKey === caller.accountKey
    );
    if (!target) {
      res.status(404).json({ ok: false, error: 'Webhook not found.' });
      return;
    }

    const receivedAt = new Date().toISOString();
    const customSummary = cleanString(
      req.body?.message || req.body?.summary,
      240,
      `Test event verified for "${target.name}"`
    );

    const eventEntry: StoredWebhookEvent = {
      id: crypto.randomUUID(),
      sourceIp: 'workspace-test',
      summary: customSummary,
      receivedAt,
    };

    target.triggerCount += 1;
    target.lastTriggeredAt = receivedAt;
    target.recentEvents = [eventEntry, ...target.recentEvents].slice(0, 15);
    writeHooksStore(all);

    pushToWorkspace(target.ownerAccountKey, {
      type: 'webhook:triggered',
      hookId: target.id,
      name: target.name,
      actionType: target.actionType,
      summary: customSummary,
      receivedAt,
    });

    res.json({ ok: true, hook: toPublicHook(target), event: eventEntry });
  });

  app.delete('/api/automation/hooks/:id', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const id = cleanString(req.params.id, 80);
    const filtered = readHooksStore().filter(
      (h) => !(h.id === id && h.ownerAccountKey === caller.accountKey)
    );
    writeHooksStore(filtered);
    res.json({ ok: true });
  });

  app.post('/api/hooks/:id', (req: Request, res: Response) => {
    const id = cleanString(req.params.id, 80);
    const all = readHooksStore();
    const target = all.find((h) => h.id === id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Webhook endpoint not found.' });
      return;
    }
    if (!target.enabled) {
      res.status(403).json({ ok: false, error: 'Webhook endpoint is paused.' });
      return;
    }

    const headerSecret = cleanString(req.headers['x-ctrl-hook-secret'], 140);
    const bearerSecret = getBearerToken(req);
    const querySecret = cleanString(req.query.secret, 140);
    const providedSecret = headerSecret || bearerSecret || querySecret;

    if (!providedSecret || !safeEqualHex(sha256(providedSecret), target.secretHash)) {
      res.status(401).json({ ok: false, error: 'Invalid or missing webhook secret.' });
      return;
    }

    let summary = '';
    if (req.body && typeof req.body === 'object') {
      const candidate =
        (req.body as Record<string, unknown>).message ??
        (req.body as Record<string, unknown>).event ??
        (req.body as Record<string, unknown>).title ??
        (req.body as Record<string, unknown>).status;
      if (typeof candidate === 'string' && candidate.trim()) {
        summary = candidate.trim().slice(0, 260);
      } else {
        summary = JSON.stringify(req.body).slice(0, 260);
      }
    } else if (typeof req.body === 'string') {
      summary = req.body.trim().slice(0, 260);
    }
    if (!summary) {
      summary = `External POST signal received by "${target.name}"`;
    }

    const receivedAt = new Date().toISOString();
    const sourceIp = cleanString(req.ip || req.socket.remoteAddress || 'external', 64);
    const eventEntry: StoredWebhookEvent = {
      id: crypto.randomUUID(),
      sourceIp,
      summary,
      receivedAt,
    };

    target.triggerCount += 1;
    target.lastTriggeredAt = receivedAt;
    target.recentEvents = [eventEntry, ...target.recentEvents].slice(0, 15);
    writeHooksStore(all);

    pushToWorkspace(target.ownerAccountKey, {
      type: 'webhook:triggered',
      hookId: target.id,
      name: target.name,
      actionType: target.actionType,
      summary,
      receivedAt,
    });

    res.json({
      ok: true,
      hookId: target.id,
      receivedAt,
      actionType: target.actionType,
    });
  });

  // --- COMPANY TEAM & ROLE-BASED ACCESS CONTROL (RBAC) ---
  const VALID_TEAM_ROLES = new Set<TeamRole>(['admin', 'operator', 'viewer']);

  app.get('/api/team', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const allTeams = readTeamsStore();
    let ownTeam = allTeams.find((t) => t.ownerAccountKey === caller.accountKey);
    if (!ownTeam) {
      const mInfo = getEffectiveMembership(caller.accountKey, caller.isAdmin);
      ownTeam = {
        ownerAccountKey: caller.accountKey,
        ownerDisplayName: caller.displayName,
        ownerEmail: caller.email,
        organizationName:
          mInfo.organizationName || `${caller.displayName}'s Organization`,
        members: [],
        updatedAt: new Date().toISOString(),
      };
    }

    const callerEmail = (caller.email || '').trim().toLowerCase();
    const memberOf = allTeams
      .filter(
        (t) =>
          t.ownerAccountKey !== caller.accountKey &&
          callerEmail &&
          t.members.some(
            (m) => m.emailOrHandle.trim().toLowerCase() === callerEmail
          )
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

    res.json({ ok: true, workspace: ownTeam, memberOf });
  });

  app.post('/api/team/organization', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const orgName = cleanString(req.body?.organizationName, 90);
    if (!orgName || orgName.length < 2) {
      res
        .status(400)
        .json({ ok: false, error: 'Organization name must be at least 2 characters.' });
      return;
    }

    const allTeams = readTeamsStore();
    const now = new Date().toISOString();
    let ownTeam = allTeams.find((t) => t.ownerAccountKey === caller.accountKey);
    if (!ownTeam) {
      ownTeam = {
        ownerAccountKey: caller.accountKey,
        ownerDisplayName: caller.displayName,
        ownerEmail: caller.email,
        organizationName: orgName,
        members: [],
        updatedAt: now,
      };
      allTeams.unshift(ownTeam);
    } else {
      ownTeam.organizationName = orgName;
      ownTeam.ownerDisplayName = caller.displayName;
      ownTeam.updatedAt = now;
    }
    writeTeamsStore(allTeams.slice(0, 200));
    res.json({ ok: true, workspace: ownTeam });
  });

  app.post('/api/team/members', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const emailOrHandle = cleanString(req.body?.emailOrHandle, 120).toLowerCase();
    const displayName = cleanString(req.body?.displayName, 80) || emailOrHandle;
    const rawRole = cleanString(req.body?.role, 20) as TeamRole;
    const role: TeamRole = VALID_TEAM_ROLES.has(rawRole) ? rawRole : 'operator';

    if (!emailOrHandle || emailOrHandle.length < 3) {
      res
        .status(400)
        .json({ ok: false, error: 'Enter a valid teammate email or handle.' });
      return;
    }

    const allTeams = readTeamsStore();
    const now = new Date().toISOString();
    let ownTeam = allTeams.find((t) => t.ownerAccountKey === caller.accountKey);
    if (!ownTeam) {
      ownTeam = {
        ownerAccountKey: caller.accountKey,
        ownerDisplayName: caller.displayName,
        ownerEmail: caller.email,
        organizationName: `${caller.displayName}'s Organization`,
        members: [],
        updatedAt: now,
      };
      allTeams.unshift(ownTeam);
    }

    if (
      ownTeam.members.some(
        (m) => m.emailOrHandle.toLowerCase() === emailOrHandle
      )
    ) {
      res
        .status(400)
        .json({ ok: false, error: 'This teammate is already in your organization.' });
      return;
    }
    if (ownTeam.members.length >= 50) {
      res
        .status(400)
        .json({ ok: false, error: 'Maximum 50 teammates per company workspace.' });
      return;
    }

    const member: StoredTeamMember = {
      id: crypto.randomUUID(),
      emailOrHandle,
      displayName,
      role,
      status: emailOrHandle.includes('@') ? 'active' : 'pending',
      addedAt: now,
    };
    ownTeam.members = [member, ...ownTeam.members];
    ownTeam.updatedAt = now;
    writeTeamsStore(allTeams.slice(0, 200));
    res.json({ ok: true, workspace: ownTeam, member });
  });

  app.patch('/api/team/members/:id/role', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const memberId = cleanString(req.params.id, 80);
    const rawRole = cleanString(req.body?.role, 20) as TeamRole;
    if (!VALID_TEAM_ROLES.has(rawRole)) {
      res.status(400).json({ ok: false, error: 'Invalid role selected.' });
      return;
    }

    const allTeams = readTeamsStore();
    const ownTeam = allTeams.find((t) => t.ownerAccountKey === caller.accountKey);
    if (!ownTeam) {
      res.status(404).json({ ok: false, error: 'Team workspace not found.' });
      return;
    }
    const target = ownTeam.members.find((m) => m.id === memberId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Team member not found.' });
      return;
    }
    target.role = rawRole;
    ownTeam.updatedAt = new Date().toISOString();
    writeTeamsStore(allTeams);
    res.json({ ok: true, workspace: ownTeam });
  });

  app.delete('/api/team/members/:id', async (req: Request, res: Response) => {
    const caller = await requireMemberCaller(req, res);
    if (!caller) return;
    const memberId = cleanString(req.params.id, 80);

    const allTeams = readTeamsStore();
    const ownTeam = allTeams.find((t) => t.ownerAccountKey === caller.accountKey);
    if (!ownTeam) {
      res.status(404).json({ ok: false, error: 'Team workspace not found.' });
      return;
    }
    ownTeam.members = ownTeam.members.filter((m) => m.id !== memberId);
    ownTeam.updatedAt = new Date().toISOString();
    writeTeamsStore(allTeams);
    res.json({ ok: true, workspace: ownTeam });
  });

  // --- CONNECTED DEVICE APPS & WHATSAPP / CHAT SYNC BRIDGE ---
  const upsertSyncedChatMessage = (params: {
    ownerAccountKey: string;
    app: SyncedAppChannel;
    appLabel: string;
    contactName: string;
    contactHandle: string;
    text: string;
    direction: 'inbound' | 'outbound';
    senderName: string;
    deliveryChannel: ChatDeliveryChannel;
    status: StoredChatMessage['status'];
    deviceId?: string;
    deviceName?: string;
    errorDetail?: string;
    incrementUnread?: boolean;
  }): { thread: StoredChatThread; message: StoredChatMessage } => {
    const storeData = readChatBridgeStore();
    const nowIso = new Date().toISOString();
    const cleanHandle = params.contactHandle.trim().slice(0, 120);
    const cleanName = params.contactName.trim().slice(0, 80) || cleanHandle || params.appLabel;
    const handleDigits = normalizePhoneDigits(cleanHandle);

    let thread = storeData.threads.find((t) => {
      if (t.ownerAccountKey !== params.ownerAccountKey || t.app !== params.app) return false;
      if (handleDigits.length >= 7 && normalizePhoneDigits(t.contactHandle) === handleDigits) {
        return true;
      }
      if (cleanHandle && t.contactHandle.toLowerCase() === cleanHandle.toLowerCase()) {
        return true;
      }
      return t.contactName.toLowerCase() === cleanName.toLowerCase();
    });

    if (!thread) {
      thread = {
        id: crypto.randomUUID(),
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
      storeData.threads.unshift(thread);
    } else {
      if (params.deviceId) thread.deviceId = params.deviceId;
      if (params.deviceName) thread.deviceName = params.deviceName;
      if (cleanName && thread.contactName === thread.contactHandle) {
        thread.contactName = cleanName;
      }
    }

    const message: StoredChatMessage = {
      id: crypto.randomUUID(),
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

    storeData.threads.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    storeData.threads = storeData.threads.slice(0, 400);
    writeChatBridgeStore(storeData);

    pushToWorkspace(params.ownerAccountKey, {
      type: 'chat:message',
      threadId: thread.id,
      thread,
      message,
    });

    return { thread, message };
  };

  app.get('/api/chat-bridge/state', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const storeData = readChatBridgeStore();
    const threads = storeData.threads
      .filter((t) => t.ownerAccountKey === caller.accountKey)
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    const tokenRec = storeData.tokens.find((t) => t.ownerAccountKey === caller.accountKey);
    const consentRec = storeData.consents.find((c) => c.ownerAccountKey === caller.accountKey);
    res.json({
      ok: true,
      threads,
      config: {
        ownerAccountKey: caller.accountKey,
        hasBridgeToken: Boolean(tokenRec),
        bridgeTokenCreatedAt: tokenRec?.createdAt,
        whatsappCloudConfigured: isWhatsAppCloudConfigured(),
        whatsappWebhookPath: '/api/webhooks/whatsapp',
        androidBridgePath: `/api/bridge/incoming/${encodeURIComponent(caller.accountKey)}`,
        consentAccepted: Boolean(
          consentRec?.permissionAcceptedAt && consentRec?.agreementAcceptedAt
        ),
        permissionAcceptedAt: consentRec?.permissionAcceptedAt,
        agreementAcceptedAt: consentRec?.agreementAcceptedAt,
      },
    });
  });

  app.post('/api/chat-bridge/consent', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }
    if (
      !isConsentTrue(req.body?.permissionAccepted) ||
      !isConsentTrue(req.body?.agreementAccepted)
    ) {
      res.status(400).json({
        ok: false,
        error: 'Both User Permission and User Agreement checkboxes are required.',
      });
      return;
    }
    const storeData = readChatBridgeStore();
    const nowIso = new Date().toISOString();
    storeData.consents = [
      {
        ownerAccountKey: caller.accountKey,
        permissionAcceptedAt: nowIso,
        agreementAcceptedAt: nowIso,
      },
      ...storeData.consents.filter((c) => c.ownerAccountKey !== caller.accountKey),
    ].slice(0, 500);
    writeChatBridgeStore(storeData);
    res.json({
      ok: true,
      consentAccepted: true,
      permissionAcceptedAt: nowIso,
      agreementAcceptedAt: nowIso,
    });
  });

  app.post('/api/chat-bridge/disconnect', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const storeData = readChatBridgeStore();
    storeData.tokens = storeData.tokens.filter((t) => t.ownerAccountKey !== caller.accountKey);
    storeData.consents = storeData.consents.filter((c) => c.ownerAccountKey !== caller.accountKey);
    writeChatBridgeStore(storeData);
    res.json({
      ok: true,
      consentAccepted: false,
      hasBridgeToken: false,
    });
  });

  app.post('/api/chat-bridge/token/rotate', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }
    const storeData = readChatBridgeStore();
    const consentRec = storeData.consents.find((c) => c.ownerAccountKey === caller.accountKey);
    if (!consentRec?.permissionAcceptedAt || !consentRec?.agreementAcceptedAt) {
      res.status(403).json({
        ok: false,
        error: 'Accept both User Permission and User Agreement checkboxes before generating a webhook token.',
      });
      return;
    }
    const rawToken = `cb_${crypto.randomBytes(24).toString('hex')}`;
    const nowIso = new Date().toISOString();
    storeData.tokens = [
      {
        ownerAccountKey: caller.accountKey,
        tokenHash: sha256(rawToken),
        createdAt: nowIso,
      },
      ...storeData.tokens.filter((t) => t.ownerAccountKey !== caller.accountKey),
    ].slice(0, 500);
    writeChatBridgeStore(storeData);

    res.json({
      ok: true,
      bridgeToken: rawToken,
      createdAt: nowIso,
      androidBridgePath: `/api/bridge/incoming/${encodeURIComponent(caller.accountKey)}`,
    });
  });

  app.post('/api/chat-bridge/threads', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const consentCheck = readChatBridgeStore().consents.find(
      (c) => c.ownerAccountKey === caller.accountKey
    );
    if (!consentCheck?.permissionAcceptedAt || !consentCheck?.agreementAcceptedAt) {
      res.status(403).json({
        ok: false,
        error: 'Accept both User Permission and User Agreement checkboxes before creating conversations.',
      });
      return;
    }
    const { app: appKey, appLabel } = normalizeSyncedApp(req.body?.app);
    const contactName = cleanString(req.body?.contactName, 80);
    const contactHandle = cleanString(req.body?.contactHandle, 120);
    const deviceId = cleanString(req.body?.deviceId, 80) || undefined;
    const customAppLabel =
      appKey === 'custom'
        ? cleanString(req.body?.appLabel, 32, appLabel)
        : appLabel;

    if (!contactName && !contactHandle) {
      res.status(400).json({ ok: false, error: 'Enter a contact name or phone number.' });
      return;
    }

    let deviceName: string | undefined;
    if (deviceId) {
      const dev = readStore().devices.find(
        (d) => d.id === deviceId && d.ownerAccountKey === caller.accountKey
      );
      deviceName = dev?.deviceName;
    }

    const storeData = readChatBridgeStore();
    const handleDigits = normalizePhoneDigits(contactHandle);
    let existing = storeData.threads.find((t) => {
      if (t.ownerAccountKey !== caller.accountKey || t.app !== appKey) return false;
      if (handleDigits.length >= 7 && normalizePhoneDigits(t.contactHandle) === handleDigits) {
        return true;
      }
      if (contactHandle && t.contactHandle.toLowerCase() === contactHandle.toLowerCase()) {
        return true;
      }
      return Boolean(contactName) && t.contactName.toLowerCase() === contactName.toLowerCase();
    });

    if (!existing) {
      const nowIso = new Date().toISOString();
      existing = {
        id: crypto.randomUUID(),
        ownerAccountKey: caller.accountKey,
        app: appKey,
        appLabel: customAppLabel,
        contactName: contactName || contactHandle,
        contactHandle,
        deviceId,
        deviceName,
        unreadCount: 0,
        lastMessagePreview: 'Conversation ready',
        lastMessageAt: nowIso,
        messages: [],
      };
      storeData.threads.unshift(existing);
      storeData.threads = storeData.threads.slice(0, 400);
      writeChatBridgeStore(storeData);
    }

    res.json({ ok: true, thread: existing });
  });

  app.post('/api/chat-bridge/threads/:id/read', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const id = cleanString(req.params.id, 80);
    const storeData = readChatBridgeStore();
    const thread = storeData.threads.find(
      (t) => t.id === id && t.ownerAccountKey === caller.accountKey
    );
    if (!thread) {
      res.status(404).json({ ok: false, error: 'Thread not found.' });
      return;
    }
    thread.unreadCount = 0;
    writeChatBridgeStore(storeData);
    res.json({ ok: true });
  });

  app.delete('/api/chat-bridge/threads/:id', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const id = cleanString(req.params.id, 80);
    const storeData = readChatBridgeStore();
    const before = storeData.threads.length;
    storeData.threads = storeData.threads.filter(
      (t) => !(t.id === id && t.ownerAccountKey === caller.accountKey)
    );
    if (storeData.threads.length === before) {
      res.status(404).json({ ok: false, error: 'Thread not found.' });
      return;
    }
    writeChatBridgeStore(storeData);
    res.json({ ok: true });
  });

  app.post('/api/chat-bridge/threads/:id/send', async (req: Request, res: Response) => {
    const caller = await resolveCallerIdentity(req);
    if (!caller.ok || !caller.strongAuth) {
      res.status(401).json({ ok: false, error: 'Verified session required.' });
      return;
    }
    const eff = getEffectiveMembership(caller.accountKey, caller.isAdmin);
    if (eff.status === 'suspended') {
      res.status(403).json({ ok: false, error: 'Account is suspended.' });
      return;
    }

    const id = cleanString(req.params.id, 80);
    const text = cleanString(req.body?.text, 2000);
    const requestedChannel = cleanString(req.body?.channel, 32) as ChatDeliveryChannel;
    const requestedDeviceId = cleanString(req.body?.deviceId, 80);

    if (!text) {
      res.status(400).json({ ok: false, error: 'Message text cannot be empty.' });
      return;
    }

    const storeData = readChatBridgeStore();
    const consentRec = storeData.consents.find((c) => c.ownerAccountKey === caller.accountKey);
    if (!consentRec?.permissionAcceptedAt || !consentRec?.agreementAcceptedAt) {
      res.status(403).json({
        ok: false,
        error: 'Accept both User Permission and User Agreement checkboxes before sending messages.',
      });
      return;
    }
    const thread = storeData.threads.find(
      (t) => t.id === id && t.ownerAccountKey === caller.accountKey
    );
    if (!thread) {
      res.status(404).json({ ok: false, error: 'Conversation thread not found.' });
      return;
    }

    const deepLink = buildAppDeepLink(thread.app, thread.contactHandle, text);
    let deliveryChannel: ChatDeliveryChannel =
      requestedChannel === 'whatsapp-cloud-api' || requestedChannel === 'direct-link'
        ? requestedChannel
        : 'device-relay';
    let status: StoredChatMessage['status'] = 'sent';
    let errorDetail: string | undefined;
    let targetDeviceId = requestedDeviceId || thread.deviceId;
    let targetDeviceName = thread.deviceName;

    if (deliveryChannel === 'whatsapp-cloud-api') {
      const waToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
      const waPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      const recipient = normalizePhoneDigits(thread.contactHandle);
      if (!waToken || !waPhoneId) {
        status = 'failed';
        errorDetail =
          'WhatsApp Cloud API credentials are not configured on server (use Push to Paired Phone or Open Link instead).';
      } else if (recipient.length < 8) {
        status = 'failed';
        errorDetail = 'Add a full phone number with country code (e.g. +923001234567) for Cloud API delivery.';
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
      const deviceStore = readStore();
      const ownedDevices = deviceStore.devices.filter(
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
        errorDetail = `Device "${targetDevice.deviceName}" has Control Lock ON. Unlock it to push messages.`;
      } else {
        targetDeviceId = targetDevice.id;
        targetDeviceName = targetDevice.deviceName;
        const cmd: RemoteCommand = {
          id: crypto.randomUUID(),
          type: 'launch-app',
          title: `${thread.appLabel} → ${thread.contactName}: ${text.slice(0, 48)}`,
          payload: deepLink.slice(0, 500),
          status: 'queued',
          createdAt: new Date().toISOString(),
        };
        if (pushToDevice(targetDevice.id, { type: 'commands', commands: [cmd] })) {
          cmd.status = 'delivered';
        }
        targetDevice.commands = [cmd, ...targetDevice.commands].slice(0, 25);
        writeStore(deviceStore);
        status = cmd.status === 'delivered' ? 'sent' : 'queued-on-device';
      }
    }

    const saved = upsertSyncedChatMessage({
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

    res.json({
      ok: true,
      thread: saved.thread,
      message: saved.message,
      deepLink,
      errorDetail,
    });
  });

  // Paired phone pushes synced chat/app notifications directly to owner's CTRL dashboard
  app.post('/api/device/messages/sync', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing device token.' });
      return;
    }
    const store = readStore();
    const device = store.devices.find((d) => d.deviceTokenHash === sha256(token));
    if (!device) {
      res.status(401).json({ ok: false, error: 'Device not registered or revoked.' });
      return;
    }
    if (!isConsentTrue(req.body?.userConsent)) {
      res.status(400).json({
        ok: false,
        error: 'User permission checkbox is required before syncing a message.',
      });
      return;
    }
    const { app: appKey, appLabel } = normalizeSyncedApp(req.body?.app);
    const contactName = cleanString(req.body?.sender || req.body?.contactName, 80);
    const contactHandle = cleanString(req.body?.contact || req.body?.contactHandle, 120);
    const text = cleanString(req.body?.text || req.body?.message, 2000);
    const direction = req.body?.direction === 'outbound' ? 'outbound' : 'inbound';

    if (!text) {
      res.status(400).json({ ok: false, error: 'Message text is required.' });
      return;
    }

    device.lastSeen = new Date().toISOString();
    writeStore(store);

    const saved = upsertSyncedChatMessage({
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

    res.json({ ok: true, threadId: saved.thread.id, messageId: saved.message.id });
  });

  // Authenticated inbound webhook endpoint for owner-authorized integrations
  app.post('/api/bridge/incoming/:ownerKey', (req: Request, res: Response) => {
    const ownerKey = cleanString(decodeURIComponent(req.params.ownerKey || ''), 128);
    const headerTok = cleanString(req.headers['x-ctrl-bridge-token'], 160);
    const bearerTok = getBearerToken(req);
    const queryTok = cleanString(req.query.token, 160);
    const provided = headerTok || bearerTok || queryTok;

    const storeData = readChatBridgeStore();
    const rec = storeData.tokens.find((t) => t.ownerAccountKey === ownerKey);
    if (!rec || !provided || !safeEqualHex(sha256(provided), rec.tokenHash)) {
      res.status(401).json({ ok: false, error: 'Invalid or missing CTRL Bridge Token.' });
      return;
    }

    const { app: appKey, appLabel } = normalizeSyncedApp(req.body?.app || req.body?.packageName);
    const contactName = cleanString(
      req.body?.sender || req.body?.title || req.body?.contactName,
      80
    );
    const contactHandle = cleanString(req.body?.contact || req.body?.phone || req.body?.handle, 120);
    const text = cleanString(req.body?.text || req.body?.message || req.body?.body, 2000);
    const deviceName = cleanString(req.body?.deviceName, 64, 'Android Notification Bridge');

    if (!text) {
      res.status(400).json({ ok: false, error: 'Notification text is required.' });
      return;
    }

    const saved = upsertSyncedChatMessage({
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

    res.json({ ok: true, threadId: saved.thread.id, messageId: saved.message.id });
  });

  // Official Meta WhatsApp Business Cloud API Webhook verification & inbound delivery
  app.get('/api/webhooks/whatsapp', (req: Request, res: Response) => {
    const mode = cleanString(req.query['hub.mode'], 32);
    const verifyTok = cleanString(req.query['hub.verify_token'], 160);
    const challenge = cleanString(req.query['hub.challenge'], 200);
    const expected = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();

    if (
      mode === 'subscribe' &&
      expected &&
      verifyTok &&
      safeEqualHex(sha256(verifyTok), sha256(expected))
    ) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
    res.status(403).send('Verification failed');
  });

  app.post('/api/webhooks/whatsapp', (req: Request, res: Response) => {
    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
    if (appSecret) {
      const sigHeader = cleanString(req.headers['x-hub-signature-256'], 128);
      if (!sigHeader.startsWith('sha256=')) {
        res.status(401).json({ ok: false, error: 'Missing webhook signature.' });
        return;
      }
      const rawBody = JSON.stringify(req.body || {});
      const computed = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
      if (!safeEqualHex(sha256(sigHeader), sha256(computed))) {
        res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
        return;
      }
    }

    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    const storeData = readChatBridgeStore();
    const configuredOwner = cleanString(process.env.WHATSAPP_OWNER_ACCOUNT_KEY, 128);

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        const contacts = Array.isArray(value?.contacts) ? value.contacts : [];
        const messages = Array.isArray(value?.messages) ? value.messages : [];

        for (const msg of messages) {
          const fromDigits = normalizePhoneDigits(String(msg?.from || ''));
          const textBody = cleanString(
            msg?.text?.body || msg?.button?.text || `[${cleanString(msg?.type, 24, 'media')}]`,
            2000
          );
          if (!fromDigits || !textBody) continue;

          const matchedContact = contacts.find(
            (c: { wa_id?: string }) => normalizePhoneDigits(String(c?.wa_id || '')) === fromDigits
          );
          const profileName = cleanString(matchedContact?.profile?.name, 80, `+${fromDigits}`);
          const matchedThread = storeData.threads.find(
            (t) => t.app === 'whatsapp' && normalizePhoneDigits(t.contactHandle) === fromDigits
          );
          const ownerKey =
            matchedThread?.ownerAccountKey ||
            configuredOwner ||
            storeData.tokens[0]?.ownerAccountKey ||
            '';
          if (!ownerKey) continue;

          upsertSyncedChatMessage({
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

    res.status(200).json({ ok: true });
  });

  // --- SEO CRAWLER ENDPOINTS ---
  const resolvePublicOrigin = (req: Request): string => {
    const configured = cleanString(process.env.APP_URL, 200).replace(/\/+$/, '');
    if (configured) return configured;
    const proto = cleanString(req.headers['x-forwarded-proto'], 16) || req.protocol || 'https';
    const host = cleanString(req.headers['x-forwarded-host'] || req.headers.host, 180) || 'localhost:3000';
    return `${proto}://${host}`;
  };

  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    res
      .type('text/plain')
      .send(
        `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ws\n\nSitemap: ${origin}/sitemap.xml\n`
      );
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${origin}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n  <url>\n    <loc>${origin}/about</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n  <url>\n    <loc>${origin}/privacy</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n  <url>\n    <loc>${origin}/terms</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n</urlset>\n`
      );
  });

  // --- HEALTH CHECK & LIVE VERSION MANIFEST ---
  app.get('/version.json', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const distVersionPath = path.resolve(process.cwd(), 'dist', 'version.json');
    if (IS_PROD && fs.existsSync(distVersionPath)) {
      try {
        const raw = fs.readFileSync(distVersionPath, 'utf8');
        res.type('application/json').send(raw);
        return;
      } catch {
        // Fallback below
      }
    }
    const mStore = readMembershipStore();
    res.json({
      buildId: 'dev',
      appVersion: mStore.siteConfig.latestAppVersion || '2.4.0',
      releasedAt: new Date().toISOString(),
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // --- VITE MIDDLEWARE (DEV) OR STATIC ASSETS (PROD) ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      if (vite.config.server.hmr !== false) {
        next();
        return;
      }
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) {
          next();
          return;
        }
        const safeClient = transformed.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* CTRL preview: HMR WebSocket skipped while DISABLE_HMR=true */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        res.setHeader('Cache-Control', 'no-cache');
        res.type('application/javascript').send(safeClient);
      } catch (err) {
        next(err);
      }
    });
    // Clean up any stale dev service worker previously registered before devOptions.enabled was turned off
    app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.type('application/javascript').send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (_) {}
    try {
      await self.registration.unregister();
    } catch (_) {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((client) => {
        try { client.navigate(client.url); } catch (_) {}
      });
    } catch (_) {}
  })());
});
`.trim());
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).type('text/plain').send('CTRL production bundle not built. Run npm run build.');
        return;
      }
      const origin = resolvePublicOrigin(req);
      let html = fs.readFileSync(indexHtmlPath, 'utf8');
      html = html
        .replace(/content="\/og-card\.jpg"/g, `content="${origin}/og-card.jpg"`)
        .replace(
          '</head>',
          `  <link rel="canonical" href="${origin}/" />\n    <meta property="og:url" content="${origin}/" />\n  </head>`
        );
      res.type('html').send(html);
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled Express error:', err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'Internal server error.' });
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CTRL HTTP + WebSocket server running on http://0.0.0.0:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

startServer();

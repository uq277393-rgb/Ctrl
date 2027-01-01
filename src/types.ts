export type NavSection =
  | 'dashboard'
  | 'mind'
  | 'projects'
  | 'comms'
  | 'systems'
  | 'automation'
  | 'security'
  | 'monitoring'
  | 'membership'
  | 'help'
  | 'admin-panel';

export interface TaskItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
}

export interface QuickNote {
  id: string;
  title: string;
  text: string;
  createdAt: string;
}

export type VaultCategory = 'Command' | 'Password' | 'Note' | 'Link' | 'Idea';

export interface VaultItem {
  id: string;
  title: string;
  category: VaultCategory;
  text: string;
  encrypted?: boolean;
  iv?: string;
  salt?: string;
  createdAt: string;
}

export interface ToolItem {
  id: string;
  name: string;
  url: string;
  domain: string;
  description: string;
  accentColor: string;
  group?: 'remote' | 'cyber';
}

export interface LabCommandExample {
  id: string;
  command: string;
  purpose: string;
  sampleOutput: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CyberCourseModule {
  id: string;
  moduleNumber: number;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  track: string;
  summary: string;
  keyConcepts: {
    heading: string;
    detail: string;
  }[];
  commands: LabCommandExample[];
  defenseChecklist: string[];
  quiz: QuizQuestion[];
}

export type DeviceKind = 'Mobile' | 'Desktop' | 'Laptop' | 'Server';

export interface ManagedDevice {
  id: string;
  name: string;
  kind: DeviceKind;
  os: string;
  agentUrl: string;
  remotePortalUrl: string;
  authToken: string;
  notes: string;
  createdAt: string;
}

export type WorkflowActionType =
  | 'open-url'
  | 'create-task'
  | 'create-note'
  | 'copy-text'
  | 'trigger-notification'
  | 'http-webhook'
  | 'ping-device';

export type WorkflowTrigger = 'manual' | 'interval' | 'on-login';

export interface WorkflowStep {
  id: string;
  label: string;
  actionType: WorkflowActionType;
  target: string;
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  trigger?: WorkflowTrigger;
  intervalMinutes?: number;
  lastRunAt?: string;
  createdAt: string;
}

export type AuditPillar =
  | 'Intelligence'
  | 'Core'
  | 'Automation'
  | 'Security'
  | 'Monitoring';

export interface AuditLogEntry {
  id: string;
  pillar: AuditPillar;
  action: string;
  detail: string;
  status: 'Verified' | 'Warning';
  timestamp: string;
}

export type ProjectStatus = 'Planning' | 'Active' | 'Review' | 'Completed';

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface ProjectItem {
  id: string;
  name: string;
  category: string;
  status: ProjectStatus;
  deadline: string;
  url: string;
  description: string;
  milestones: ProjectMilestone[];
  createdAt: string;
}

export type AccountCategory = 'Work' | 'Personal' | 'Cloud' | 'Dev' | 'Social';

export interface AccountRecord {
  id: string;
  service: string;
  category: AccountCategory;
  identifier: string;
  secret: string;
  totpSecret?: string;
  loginUrl: string;
  twoFactorEnabled: boolean;
  notes: string;
  createdAt: string;
}

export type EmailFolder = 'Draft' | 'Sent' | 'Follow-Up';

export interface EmailRecord {
  id: string;
  to: string;
  subject: string;
  body: string;
  folder: EmailFolder;
  updatedAt: string;
}

export type ConnectorKind = 'REST API' | 'Webhook' | 'Local AI' | 'Cloud Service';

export interface SystemConnector {
  id: string;
  name: string;
  kind: ConnectorKind;
  endpointUrl: string;
  method: 'GET' | 'POST';
  description: string;
  lastStatus?: number;
  lastLatencyMs?: number;
  lastCheckedAt?: string;
  createdAt: string;
}

export type MindDomain =
  | 'Core Platform'
  | 'Projects'
  | 'Accounts & Email'
  | 'Device Control'
  | 'Automation'
  | 'Security'
  | 'Monitoring & Data'
  | 'Developer APIs'
  | 'General Knowledge'
  | 'Community Learned';

export type MindActionType =
  | 'none'
  | 'navigate'
  | 'create-task'
  | 'create-note'
  | 'create-project'
  | 'run-audit';

export interface MindSkill {
  id: string;
  conceptTitle: string;
  domain: MindDomain;
  conceptTags: string[];
  corePrinciple: string;
  explanation: string;
  howToSteps: string[];
  actionType: MindActionType;
  actionTarget?: string;
  source: 'built-in' | 'admin-trained' | 'community-promoted';
  updatedAt: string;
}

export interface MindCandidateInsight {
  id: string;
  topic: string;
  insightText: string;
  concepts: string[];
  qualityReason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface MindChatMessage {
  id: string;
  role: 'user' | 'ctrl';
  text: string;
  thinkingSteps?: string[];
  matchedConcepts?: string[];
  suggestedAction?: {
    label: string;
    actionType: MindActionType;
    actionTarget?: string;
  };
  learnedNote?: string;
  timestamp: string;
}

export interface InAppViewerTarget {
  title: string;
  url: string;
  category?: string;
  description?: string;
}

export interface AdminAccountWorkspaceSnapshot {
  tasks: TaskItem[];
  notes: QuickNote[];
  projects: ProjectItem[];
  accounts: {
    id: string;
    service: string;
    category: AccountCategory;
    identifier: string;
    loginUrl: string;
    twoFactorEnabled: boolean;
    notes: string;
    hasSecret: boolean;
    createdAt: string;
  }[];
  emails: EmailRecord[];
  vaultItems: {
    id: string;
    title: string;
    category: VaultCategory;
    encrypted: boolean;
    createdAt: string;
  }[];
  devices: {
    id: string;
    name: string;
    kind: DeviceKind;
    os: string;
    agentUrl: string;
    remotePortalUrl: string;
    notes: string;
    createdAt: string;
  }[];
  workflows: AutomationWorkflow[];
  connectors: SystemConnector[];
  auditLogs: AuditLogEntry[];
  completedModuleIds: string[];
}

export interface AdminAccountRecord {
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
  workspace: AdminAccountWorkspaceSnapshot;
}

export interface CtrlMailMessage {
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

export interface CtrlMailDirectoryEntry {
  address: string;
  displayName: string;
  accountKey: string;
}

export type BackgroundScheduleActionType =
  | 'http-webhook'
  | 'create-task'
  | 'create-note'
  | 'ctrl-alert';

export interface ServerScheduleRunEntry {
  id: string;
  ok: boolean;
  detail: string;
  ranAt: string;
}

export interface ServerBackgroundSchedule {
  id: string;
  ownerAccountKey: string;
  name: string;
  description: string;
  actionType: BackgroundScheduleActionType;
  target: string;
  intervalMinutes: number;
  enabled: boolean;
  createdAt: string;
  lastRunAt?: string;
  nextRunAt: string;
  runHistory: ServerScheduleRunEntry[];
}

export type WebhookTriggerActionType =
  | 'ctrl-alert'
  | 'create-task'
  | 'create-note';

export interface WebhookEventEntry {
  id: string;
  sourceIp: string;
  summary: string;
  receivedAt: string;
}

export interface WebhookTriggerItem {
  id: string;
  name: string;
  actionType: WebhookTriggerActionType;
  enabled: boolean;
  triggerCount: number;
  lastTriggeredAt?: string;
  recentEvents: WebhookEventEntry[];
  createdAt: string;
}

export type MembershipTier = 'local' | 'member' | 'admin';
export type AccountGovernanceStatus = 'active' | 'suspended';
export type MembershipPlanId =
  | 'free_local'
  | 'personal_monthly'
  | 'personal_yearly'
  | 'company_monthly'
  | 'company_yearly'
  | 'admin_verified';
export type BillingCycle = 'none' | 'monthly' | 'yearly';
export type CustomerSegment = 'local' | 'company';

export interface SiteGovernanceConfig {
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

export interface MembershipRequestRecord {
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

export interface MembershipCodeSummary {
  id: string;
  label: string;
  planId?: MembershipPlanId;
  maxUses: number;
  usedCount: number;
  revoked: boolean;
  expiresAt: string;
  expired: boolean;
  createdAt: string;
}

export interface MembershipStatusPayload {
  tier: MembershipTier;
  status: AccountGovernanceStatus;
  source: string;
  accountKey: string;
  isAdmin: boolean;
  strongAuth: boolean;
  planId?: MembershipPlanId;
  planName?: string;
  customerSegment?: CustomerSegment;
  billingCycle?: BillingCycle;
  pricePkr?: number;
  maxDevices?: number;
  organizationName?: string;
  expiresAt?: string;
  siteConfig: SiteGovernanceConfig;
  myRequests: MembershipRequestRecord[];
}

export type MobileAppCategory =
  | 'Social'
  | 'Media'
  | 'Communication'
  | 'Utility'
  | 'Browser'
  | 'Custom';

export interface MobileAppEntry {
  id: string;
  name: string;
  packageOrUri: string;
  category: MobileAppCategory;
  platform: string;
  source: 'preset' | 'user' | 'android-bridge';
}

export type MobileRemoteCommandType =
  | 'alert'
  | 'vibrate'
  | 'open-url'
  | 'clipboard-push'
  | 'launch-app'
  | 'ring-siren'
  | 'screen-flash'
  | 'request-location';

export interface MobileDeviceCommandRecord {
  id: string;
  type: MobileRemoteCommandType;
  title: string;
  payload: string;
  status: 'queued' | 'delivered' | 'executed';
  createdAt: string;
  executedAt?: string;
}

export interface PairedDeviceRecord {
  id: string;
  ownerAccountKey: string;
  ownerName: string;
  ownerEmail?: string;
  deviceName: string;
  kind: DeviceKind;
  platform: string;
  cpuCores: string;
  memoryInfo: string;
  viewport: string;
  battery: string;
  networkInfo?: string;
  locked: boolean;
  strictConfirm: boolean;
  apps: MobileAppEntry[];
  lastLocation?: {
    lat: number;
    lng: number;
    accuracy: number;
    updatedAt: string;
  };
  enrolledAt: string;
  lastSeen: string;
  isOnline: boolean;
  commands: MobileDeviceCommandRecord[];
}

export interface DeviceSecurityEvent {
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

export type TeamRole = 'admin' | 'operator' | 'viewer';

export interface TeamMemberRecord {
  id: string;
  emailOrHandle: string;
  displayName: string;
  role: TeamRole;
  status: 'active' | 'pending';
  addedAt: string;
}

export interface TeamWorkspaceRecord {
  ownerAccountKey: string;
  ownerDisplayName: string;
  ownerEmail?: string;
  organizationName: string;
  members: TeamMemberRecord[];
  updatedAt: string;
}

export interface TeamMembershipSummary {
  organizationName: string;
  ownerDisplayName: string;
  role: TeamRole;
  addedAt: string;
}

export type SyncedAppChannel =
  | 'whatsapp'
  | 'telegram'
  | 'sms'
  | 'instagram'
  | 'email'
  | 'slack'
  | 'custom';

export type ChatDeliveryChannel =
  | 'notification-sync'
  | 'device-relay'
  | 'direct-link'
  | 'whatsapp-cloud-api';

export interface SyncedChatMessage {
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

export interface SyncedChatThread {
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
  messages: SyncedChatMessage[];
}

export interface ChatBridgeConfigSummary {
  ownerAccountKey: string;
  hasBridgeToken: boolean;
  bridgeTokenCreatedAt?: string;
  whatsappCloudConfigured: boolean;
  whatsappWebhookPath: string;
  androidBridgePath: string;
  consentAccepted: boolean;
  permissionAcceptedAt?: string;
  agreementAcceptedAt?: string;
}

export type DeviceModePreference = 'auto' | 'desktop' | 'mobile';
export type DetectedDeviceMode = 'desktop' | 'mobile';

export interface ConnectRequestRecord {
  id: string;
  ownerAccountKey: string;
  ownerEmail?: string;
  ownerName: string;
  requesterSessionId: string;
  requesterDeviceLabel: string;
  requesterMode: DetectedDeviceMode;
  targetMode: 'any' | DetectedDeviceMode;
  verificationCode: string;
  status: 'pending' | 'approved' | 'declined' | 'expired';
  deviceId?: string;
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string;
}

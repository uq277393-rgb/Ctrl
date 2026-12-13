export type NavSection =
  | 'dashboard'
  | 'mind'
  | 'projects'
  | 'comms'
  | 'systems'
  | 'automation'
  | 'security'
  | 'monitoring'
  | 'admin-accounts';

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



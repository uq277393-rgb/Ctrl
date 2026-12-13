import type {
  AccountRecord,
  AuditLogEntry,
  AuditPillar,
  AutomationWorkflow,
  ManagedDevice,
  ProjectItem,
  ProjectStatus,
  QuickNote,
  SystemConnector,
  TaskItem,
  VaultItem,
} from '../types';
import { runSecurityAudit } from './cryptoVault';

export interface SystemAlert {
  id: string;
  level: 'Warning' | 'Info';
  source: AuditPillar;
  message: string;
}

export interface WorkspaceAnalytics {
  taskCompletionPct: number;
  projectStatusCounts: Record<ProjectStatus, number>;
  milestoneCompletionPct: number;
  twoFactorCoveragePct: number;
  securityScore: number;
  pillarCounts: Record<AuditPillar, number>;
  alerts: SystemAlert[];
}

export function computeWorkspaceAnalytics(params: {
  tasks: TaskItem[];
  projects: ProjectItem[];
  accounts: AccountRecord[];
  vaultItems: VaultItem[];
  devices: ManagedDevice[];
  workflows: AutomationWorkflow[];
  logs: AuditLogEntry[];
}): WorkspaceAnalytics {
  const { tasks, projects, accounts, vaultItems, devices, workflows, logs } =
    params;

  const doneTasks = tasks.filter((t) => t.completed).length;
  const taskCompletionPct =
    tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 0;

  const projectStatusCounts: Record<ProjectStatus, number> = {
    Planning: 0,
    Active: 0,
    Review: 0,
    Completed: 0,
  };
  let totalMilestones = 0;
  let doneMilestones = 0;
  const overdueProjects: string[] = [];
  const todayStr = new Date().toISOString().slice(0, 10);

  for (const p of projects) {
    projectStatusCounts[p.status] += 1;
    totalMilestones += p.milestones.length;
    doneMilestones += p.milestones.filter((m) => m.done).length;
    if (
      p.deadline &&
      p.deadline < todayStr &&
      p.status !== 'Completed'
    ) {
      overdueProjects.push(p.name);
    }
  }

  const milestoneCompletionPct =
    totalMilestones > 0
      ? Math.round((doneMilestones / totalMilestones) * 100)
      : 0;

  const twoFaEnabled = accounts.filter((a) => a.twoFactorEnabled).length;
  const twoFactorCoveragePct =
    accounts.length > 0
      ? Math.round((twoFaEnabled / accounts.length) * 100)
      : 100;

  const audit = runSecurityAudit(accounts, vaultItems, devices);

  const pillarCounts: Record<AuditPillar, number> = {
    Intelligence: 0,
    Core: 0,
    Automation: 0,
    Security: 0,
    Monitoring: 0,
  };
  for (const entry of logs) {
    pillarCounts[entry.pillar] += 1;
  }

  const alerts: SystemAlert[] = [];

  if (overdueProjects.length > 0) {
    alerts.push({
      id: 'alert-overdue-projects',
      level: 'Warning',
      source: 'Core',
      message: `${overdueProjects.length} project(s) past deadline: ${overdueProjects.slice(0, 2).join(', ')}`,
    });
  }

  for (const finding of audit.findings.slice(0, 3)) {
    alerts.push({
      id: `alert-${finding.id}`,
      level: finding.severity === 'Low' ? 'Info' : 'Warning',
      source: 'Security',
      message: finding.title,
    });
  }

  const scheduledCount = workflows.filter(
    (w) => w.trigger === 'interval'
  ).length;
  if (scheduledCount > 0) {
    alerts.push({
      id: 'alert-scheduled-flows',
      level: 'Info',
      source: 'Automation',
      message: `${scheduledCount} scheduled automation workflow(s) active during this browser session.`,
    });
  }

  return {
    taskCompletionPct,
    projectStatusCounts,
    milestoneCompletionPct,
    twoFactorCoveragePct,
    securityScore: audit.score,
    pillarCounts,
    alerts,
  };
}

export interface WorkspaceBackupPayload {
  version: '2.0';
  exportedAt: string;
  tasks: TaskItem[];
  notes: QuickNote[];
  projects: ProjectItem[];
  accounts: AccountRecord[];
  vaultItems: VaultItem[];
  workflows: AutomationWorkflow[];
  devices: ManagedDevice[];
  connectors: SystemConnector[];
}

export function buildWorkspaceBackup(
  data: Omit<WorkspaceBackupPayload, 'version' | 'exportedAt'>
): string {
  const payload: WorkspaceBackupPayload = {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(
  rawJson: string
): Partial<WorkspaceBackupPayload> | null {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      tasks: Array.isArray(parsed.tasks) ? (parsed.tasks as TaskItem[]) : undefined,
      notes: Array.isArray(parsed.notes) ? (parsed.notes as QuickNote[]) : undefined,
      projects: Array.isArray(parsed.projects)
        ? (parsed.projects as ProjectItem[])
        : undefined,
      accounts: Array.isArray(parsed.accounts)
        ? (parsed.accounts as AccountRecord[])
        : undefined,
      vaultItems: Array.isArray(parsed.vaultItems)
        ? (parsed.vaultItems as VaultItem[])
        : undefined,
      workflows: Array.isArray(parsed.workflows)
        ? (parsed.workflows as AutomationWorkflow[])
        : undefined,
      devices: Array.isArray(parsed.devices)
        ? (parsed.devices as ManagedDevice[])
        : undefined,
      connectors: Array.isArray(parsed.connectors)
        ? (parsed.connectors as SystemConnector[])
        : undefined,
    };
  } catch {
    return null;
  }
}

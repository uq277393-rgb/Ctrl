import type { NavSection, VaultCategory } from '../types';

export interface CtrlExecutionPlan {
  instruction: string;
  objective: string;
  technologies: string[];
  permissionStatus: string;
  riskLevel: 'Low' | 'Standard' | 'Elevated';
  steps: string[];
  actionKind:
    | 'create-task'
    | 'create-note'
    | 'create-project'
    | 'create-account'
    | 'create-vault'
    | 'draft-email'
    | 'open-url'
    | 'navigate'
    | 'security-scan'
    | 'health-check'
    | 'log-note';
  payload: {
    text?: string;
    title?: string;
    url?: string;
    section?: NavSection;
    to?: string;
    subject?: string;
    vaultCategory?: VaultCategory;
  };
}

const URL_CONNECTOR_MAP: Record<string, { url: string; title: string }> = {
  youtube: { url: 'https://www.youtube.com', title: 'YouTube' },
  google: { url: 'https://www.google.com', title: 'Google Search' },
  gmail: { url: 'https://mail.google.com', title: 'Gmail' },
  github: { url: 'https://github.com', title: 'GitHub' },
  chatgpt: { url: 'https://chatgpt.com', title: 'ChatGPT' },
  virustotal: { url: 'https://www.virustotal.com', title: 'VirusTotal' },
  shodan: { url: 'https://www.shodan.io', title: 'Shodan' },
  cyberchef: { url: 'https://gchq.github.io/CyberChef/', title: 'CyberChef' },
  remotedesktop: {
    url: 'https://remotedesktop.google.com/access',
    title: 'Chrome Remote Desktop',
  },
  tailscale: {
    url: 'https://login.tailscale.com/admin/machines',
    title: 'Tailscale Machines',
  },
};

export function analyzeCtrlInstruction(
  raw: string,
  operatorName: string
): CtrlExecutionPlan {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  // 1. Direct or phrased web connectors
  for (const [key, target] of Object.entries(URL_CONNECTOR_MAP)) {
    if (lower === key || lower === `open ${key}` || lower === `launch ${key}`) {
      return {
        instruction: trimmed,
        objective: `Open ${target.title} connector in isolated browser tab`,
        technologies: ['CTRL Core', 'Web Connector'],
        permissionStatus: `Authorized (${operatorName})`,
        riskLevel: 'Low',
        steps: [
          `Validate outbound HTTPS policy (${target.url})`,
          `Launch ${target.title} with noopener isolation`,
          'Record connector launch in CTRL Monitoring',
        ],
        actionKind: 'open-url',
        payload: { url: target.url, title: target.title },
      };
    }
  }

  // 2. Security & threat posture scan command
  if (
    lower === 'scan' ||
    lower.includes('security scan') ||
    lower.includes('audit security') ||
    lower.includes('check security') ||
    lower.includes('threat check')
  ) {
    return {
      instruction: trimmed,
      objective: 'Run real-time CTRL Security & Account Hygiene Audit',
      technologies: ['CTRL Security', 'Threat Analyzer'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: [
        'Inspect saved accounts for missing 2FA and weak or reused secrets',
        'Verify Vault encryption coverage and login URL transport security',
        'Open Security Hub with live posture report',
      ],
      actionKind: 'security-scan',
      payload: { section: 'security' },
    };
  }

  // 3. System health sweep command
  if (
    lower === 'health' ||
    lower === 'ping devices' ||
    lower.includes('health check') ||
    lower.includes('system status')
  ) {
    return {
      instruction: trimmed,
      objective: 'Run CTRL Monitoring & Connected Systems Health Sweep',
      technologies: ['CTRL Monitoring', 'Core Telemetry'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: [
        'Collect active client network and memory posture',
        'Open CTRL Monitoring to inspect device & audit logs',
      ],
      actionKind: 'health-check',
      payload: { section: 'monitoring' },
    };
  }

  // 4. Project creation
  if (
    lower.startsWith('project ') ||
    lower.startsWith('create project ') ||
    lower.startsWith('new project ')
  ) {
    const projectName = trimmed
      .replace(/^(create\s+|new\s+)?project[:\s]+/i, '')
      .trim();
    return {
      instruction: trimmed,
      objective: `Create active project "${projectName || 'New CTRL Project'}"`,
      technologies: ['CTRL Intelligence', 'Projects Engine'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: [
        'Extract project name and initialize milestone tracking',
        'Save project into persistent workspace store',
        'Route operator to Projects workspace',
      ],
      actionKind: 'create-project',
      payload: { title: projectName || 'New CTRL Project' },
    };
  }

  // 5. Vault item creation
  if (
    lower.startsWith('vault ') ||
    lower.startsWith('save vault ') ||
    lower.startsWith('add vault ')
  ) {
    const rest = trimmed
      .replace(/^(save\s+|add\s+)?vault[:\s]+/i, '')
      .trim();
    const parts = rest.split(/\s*::\s*|\s+-\s+/);
    const title = parts[0]?.trim() || 'Vault Entry';
    const text = parts.slice(1).join(' - ').trim() || rest;
    return {
      instruction: trimmed,
      objective: `Store entry "${title}" in CTRL Security Vault`,
      technologies: ['CTRL Security', 'Cyber Vault'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Elevated',
      steps: [
        'Classify entry for Cyber Vault storage',
        'Store item securely in Security Vault',
        'Open Security Hub for optional AES-256-GCM encryption',
      ],
      actionKind: 'create-vault',
      payload: {
        title,
        text: text || title,
        vaultCategory: 'Note',
      },
    };
  }

  // 6. Email drafting
  if (
    lower.startsWith('email ') ||
    lower.startsWith('draft email ') ||
    lower.startsWith('send email ')
  ) {
    const rest = trimmed
      .replace(/^(draft\s+|send\s+)?email[:\s]+/i, '')
      .trim();
    const emailMatch = rest.match(/([^\s@]+@[^\s@]+\.[^\s@]+)/);
    const to = emailMatch ? emailMatch[1] : '';
    const subject = rest.replace(to, '').trim() || 'CTRL Follow-Up';

    return {
      instruction: trimmed,
      objective: to
        ? `Draft structured email to ${to}`
        : `Create email draft "${subject}"`,
      technologies: ['CTRL Intelligence', 'Email Hub'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Standard',
      steps: [
        'Parse recipient and subject details',
        'Generate structured message draft in Email Hub',
        'Open Accounts & Email ready for review and dispatch',
      ],
      actionKind: 'draft-email',
      payload: { to, subject },
    };
  }

  // 7. Account creation
  if (
    lower.startsWith('account ') ||
    lower.startsWith('add account ') ||
    lower.startsWith('save account ')
  ) {
    const rest = trimmed
      .replace(/^(add\s+|save\s+)?account[:\s]+/i, '')
      .trim();
    const parts = rest.split(/\s+/);
    const service = parts[0] || 'Platform Account';
    const identifier = parts.slice(1).join(' ') || operatorName;

    return {
      instruction: trimmed,
      objective: `Register account record for ${service}`,
      technologies: ['CTRL Security', 'Accounts Manager'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Standard',
      steps: [
        'Parse service name and account identifier',
        'Store account profile with 2FA tracking enabled',
        'Open Accounts & Email hub',
      ],
      actionKind: 'create-account',
      payload: { title: service, text: identifier },
    };
  }

  // 8. Task creation
  if (
    lower.startsWith('task ') ||
    lower.startsWith('add task ') ||
    lower.includes('remind me')
  ) {
    const cleanTask = trimmed
      .replace(/^(add\s+)?task[:\s]+/i, '')
      .replace(/^remind\s+me\s+(to\s+)?/i, '')
      .trim();
    return {
      instruction: trimmed,
      objective: `Schedule operational task "${cleanTask || trimmed}"`,
      technologies: ['CTRL Intelligence', 'Tasks Store'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: [
        'Extract task item from natural command',
        'Save task into Command Center checklist',
        'Record verified action in Monitoring',
      ],
      actionKind: 'create-task',
      payload: { text: cleanTask || trimmed },
    };
  }

  // 9. Quick note creation
  if (lower.startsWith('note ') || lower.startsWith('save note ')) {
    const cleanNote = trimmed.replace(/^(save\s+)?note[:\s]+/i, '').trim();
    return {
      instruction: trimmed,
      objective: 'Save quick note into CTRL workspace',
      technologies: ['CTRL Intelligence', 'Notes Store'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: [
        'Capture note content',
        'Append timestamped note to Quick Notes',
        'Log verification in CTRL Monitoring',
      ],
      actionKind: 'create-note',
      payload: { title: 'CTRL Note', text: cleanNote || trimmed },
    };
  }

  // 10. Navigation across CTRL sections
  if (
    lower.includes('ctrl mind') ||
    lower === 'mind' ||
    lower === 'brain' ||
    lower.includes('train mind')
  ) {
    return {
      instruction: trimmed,
      objective: 'Open CTRL Mind Conceptual Intelligence',
      technologies: ['CTRL Mind', 'Conceptual Reasoning'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: ['Load trained & built-in conceptual skills', 'Open CTRL Mind'],
      actionKind: 'navigate',
      payload: { section: 'mind' },
    };
  }

  if (lower.includes('project')) {
    return {
      instruction: trimmed,
      objective: 'Open Projects & Milestones Workspace',
      technologies: ['CTRL Core', 'Projects Engine'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: ['Verify session', 'Open Projects workspace'],
      actionKind: 'navigate',
      payload: { section: 'projects' },
    };
  }

  if (
    lower.includes('email') ||
    lower.includes('account') ||
    lower.includes('mail')
  ) {
    return {
      instruction: trimmed,
      objective: 'Open Accounts & Email Hub',
      technologies: ['CTRL Core', 'Accounts & Email'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: ['Verify session', 'Open Accounts & Email workspace'],
      actionKind: 'navigate',
      payload: { section: 'comms' },
    };
  }

  if (
    lower.includes('device') ||
    lower.includes('mobile') ||
    lower.includes('pc') ||
    lower.includes('computer') ||
    lower.includes('system') ||
    lower.includes('api') ||
    lower.includes('connector')
  ) {
    return {
      instruction: trimmed,
      objective: 'Open Core Systems, Device Control & Connectors',
      technologies: ['CTRL Core', 'Device APIs', 'Developer Ecosystem'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: [
        'Load active device telemetry, connectors, and developer APIs',
        'Open Core Systems view',
      ],
      actionKind: 'navigate',
      payload: { section: 'systems' },
    };
  }

  if (lower.includes('workflow') || lower.includes('automate')) {
    return {
      instruction: trimmed,
      objective: 'Open CTRL Automation Workflows & Scheduler',
      technologies: ['CTRL Automation', 'Scheduler Engine'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: ['Load saved workflows and triggers', 'Open CTRL Automation'],
      actionKind: 'navigate',
      payload: { section: 'automation' },
    };
  }

  if (
    lower.includes('security') ||
    lower.includes('vault') ||
    lower.includes('cyber') ||
    lower.includes('encrypt')
  ) {
    return {
      instruction: trimmed,
      objective: 'Open CTRL Security Vault, Encryption & Cyber Defense Labs',
      technologies: ['CTRL Security', 'AES-256-GCM', 'Threat Analyzer'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: ['Verify session', 'Open CTRL Security Hub'],
      actionKind: 'navigate',
      payload: { section: 'security' },
    };
  }

  if (
    lower.includes('monitor') ||
    lower.includes('log') ||
    lower.includes('audit') ||
    lower.includes('analytics') ||
    lower.includes('data')
  ) {
    return {
      instruction: trimmed,
      objective: 'Open CTRL Monitoring, Alerts & Data Intelligence',
      technologies: ['CTRL Monitoring', 'Data Intelligence'],
      permissionStatus: `Authorized (${operatorName})`,
      riskLevel: 'Low',
      steps: ['Aggregate live telemetry & charts', 'Open CTRL Monitoring'],
      actionKind: 'navigate',
      payload: { section: 'monitoring' },
    };
  }

  // 11. Default directive logging
  return {
    instruction: trimmed,
    objective: 'Record operator directive in workspace',
    technologies: ['CTRL Intelligence', 'CTRL Monitoring'],
    permissionStatus: `Authorized (${operatorName})`,
    riskLevel: 'Low',
    steps: [
      'Verify operator authorization',
      'Save directive to Quick Notes',
      'Record execution report in Monitoring',
    ],
    actionKind: 'log-note',
    payload: { title: 'CTRL Directive', text: trimmed },
  };
}

export interface PromptComparisonVariant {
  id: string;
  target: string;
  focus: string;
  prompt: string;
  launchUrl?: string;
}

export function buildMultiAiPrompts(goal: string): PromptComparisonVariant[] {
  const clean = goal.trim();
  if (!clean) return [];

  return [
    {
      id: 'architect',
      target: 'Architecture & Systems',
      focus: 'Best for technical planning & system design',
      prompt: `Act as a senior systems architect. Objective: "${clean}".\nProvide:\n1. Clear modular architecture and boundaries\n2. Data flow and API contracts\n3. Security risks and mitigations\n4. Step-by-step implementation order.`,
      launchUrl: 'https://chatgpt.com',
    },
    {
      id: 'execution',
      target: 'Rapid Execution & Checklist',
      focus: 'Best for immediate step-by-step action',
      prompt: `Break down "${clean}" into concrete, verifiable steps I can execute today.\nInclude tools required, estimated time per step, and verification criteria for each step.`,
      launchUrl: 'https://claude.ai',
    },
    {
      id: 'security',
      target: 'Security & Threat Review',
      focus: 'Best for hardening & risk optimization',
      prompt: `Perform a defensive security review for "${clean}".\nIdentify authentication gaps, data exposure risks, input validation requirements, and least-privilege safeguards.`,
      launchUrl: 'https://gemini.google.com',
    },
  ];
}

export const EMAIL_TEMPLATES: {
  id: string;
  label: string;
  subject: string;
  buildBody: (operatorName: string) => string;
}[] = [
  {
    id: 'project-update',
    label: 'Project Status Update',
    subject: 'Project Progress & Next Milestones',
    buildBody: (name) =>
      `Hi,\n\nSharing a quick update on our current project milestones:\n- Completed: [Add completed items]\n- In Progress: [Add active items]\n- Next Up: [Add next steps]\n\nLet me know if you need any adjustments.\n\nBest regards,\n${name}`,
  },
  {
    id: 'client-followup',
    label: 'Client Follow-Up',
    subject: 'Following Up on Our Next Steps',
    buildBody: (name) =>
      `Hello,\n\nI wanted to follow up regarding our recent discussion and confirm our timeline for the upcoming deliverables.\n\nPlease share a convenient time if you would like to review details.\n\nBest regards,\n${name}`,
  },
  {
    id: 'security-notice',
    label: 'Security & Access Review',
    subject: 'Action Required: Account & Security Verification',
    buildBody: (name) =>
      `Team,\n\nPlease verify that 2FA is active on all shared accounts and rotate any temporary access tokens scheduled for review this week.\n\nRegards,\n${name}`,
  },
];

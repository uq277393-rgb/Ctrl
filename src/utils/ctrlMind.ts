import type {
  MindActionType,
  MindDomain,
  MindSkill,
  NavSection,
} from '../types';
import type { WorkspaceAnalytics } from './dataIntel';

export interface MindWorkspaceContext {
  operatorName: string;
  isAdmin: boolean;
  tasksTotal: number;
  tasksCompleted: number;
  notesCount: number;
  projectsCount: number;
  accountsCount: number;
  emailsCount: number;
  vaultCount: number;
  encryptedVaultCount: number;
  devicesCount: number;
  workflowsCount: number;
  connectorsCount: number;
  analytics: WorkspaceAnalytics;
}

export interface MindReasoningResult {
  replyText: string;
  thinkingSteps: string[];
  matchedConcepts: string[];
  primaryDomain?: MindDomain;
  suggestedAction?: {
    label: string;
    actionType: MindActionType;
    actionTarget?: string;
  };
  learnedCandidate?: {
    topic: string;
    insightText: string;
    concepts: string[];
    qualityReason: string;
  };
}

export const BUILTIN_MIND_SKILLS: MindSkill[] = [
  {
    id: 'builtin-ctrl-vision',
    conceptTitle: 'CTRL Universal Coordination Philosophy',
    domain: 'Core Platform',
    conceptTags: [
      'ctrl',
      'vision',
      'mission',
      'pillar',
      'architecture',
      'system',
      'ecosystem',
      'kya',
      'what',
      'about',
      'purpose',
      'platform',
    ],
    corePrinciple:
      'CTRL connects Intelligence, Core Systems, Security, Automation, and Monitoring so every authorized technology cooperates under explicit user control.',
    explanation:
      'Instead of keeping tasks, notes, accounts, projects, cybersecurity tools, APIs, and remote devices isolated in separate apps, CTRL unifies them behind five coordinated pillars with human approval before sensitive actions.',
    howToSteps: [
      'Use Command Center for natural-language planning, daily tasks, and quick notes.',
      'Manage real work across Projects, Accounts & Email, and Core Systems.',
      'Protect credentials in Cyber Vault and audit hygiene in Threat & Crypto Lab.',
    ],
    actionType: 'navigate',
    actionTarget: 'dashboard',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-command-center',
    conceptTitle: 'Command Center, Tasks, Notes & Multi-AI Switcher',
    domain: 'Core Platform',
    conceptTags: [
      'command',
      'dashboard',
      'task',
      'todo',
      'note',
      'prompt',
      'ollama',
      'chatgpt',
      'claude',
      'gemini',
      'kaam',
      'likho',
      'plan',
    ],
    corePrinciple:
      'Every directive flows from intent analysis to an explicit execution plan before modifying workspace records.',
    explanation:
      'Command Center lets you manage daily tasks, capture timestamped notes, execute instructions (like "project Website" or "security scan"), and optimize structured prompts for ChatGPT, Claude, Gemini, or Ollama.',
    howToSteps: [
      'Type structured commands in CTRL Instruction Coordinator and approve the generated plan.',
      'Open Multi-AI Switcher to generate tailored prompts or run inference on Ollama.',
      'Track daily checklist completion and save operational notes directly below.',
    ],
    actionType: 'navigate',
    actionTarget: 'dashboard',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-projects',
    conceptTitle: 'Projects, Lifecycle Stages & Milestones',
    domain: 'Projects',
    conceptTags: [
      'project',
      'milestone',
      'deadline',
      'roadmap',
      'plan',
      'progress',
      'delivery',
      'overdue',
      'review',
    ],
    corePrinciple:
      'Breaking work into verifiable milestones prevents silent deadline drift across Planning, Active, Review, and Completed stages.',
    explanation:
      'The Projects workspace tracks your active builds, repository or live links, deadlines, and milestone checklists. CTRL Data Intelligence automatically watches for overdue deadlines and surfaces alerts on your dashboard.',
    howToSteps: [
      'Open Projects and create a project with a target deadline and status.',
      'Add granular milestones inside any project card and check them off as work completes.',
      'Monitor overall milestone completion percentage in CTRL Monitoring.',
    ],
    actionType: 'navigate',
    actionTarget: 'projects',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-accounts-email',
    conceptTitle: 'Accounts Registry, 2FA Tracking & Email Hub',
    domain: 'Accounts & Email',
    conceptTags: [
      'account',
      'email',
      'mail',
      'gmail',
      '2fa',
      'two-factor',
      'login',
      'draft',
      'template',
      'hisab',
      'message',
    ],
    corePrinciple:
      'Centralized account visibility exposes missing 2FA, weak secrets, and credential reuse before attackers can exploit them.',
    explanation:
      'Accounts & Email tracks your Work, Personal, Cloud, Dev, and Social accounts with 2FA verification toggles alongside an Email Hub featuring ready templates (Project Update, Client Follow-Up, Security Notice) and mailto dispatch.',
    howToSteps: [
      'Register each platform under Accounts and mark whether 2FA is active.',
      'Use Email Hub templates to draft structured messages and open them in your mail client or Gmail.',
      'Review 2FA coverage percentage inside Security & Monitoring.',
    ],
    actionType: 'navigate',
    actionTarget: 'comms',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-device-control',
    conceptTitle: 'Mobile & PC Device Control, Companion Agent & Consented Fleet',
    domain: 'Device Control',
    conceptTags: [
      'device',
      'mobile',
      'phone',
      'mbl',
      'pc',
      'computer',
      'laptop',
      'server',
      'remote',
      'agent',
      'invite',
      'enroll',
      'admin',
      'fleet',
      'control',
      'heartbeat',
    ],
    corePrinciple:
      'Remote device coordination requires explicit owner consent, least-privilege tokens, and transparent local companion agents—never covert access.',
    explanation:
      'Core Systems lets you register personal devices with companion agent URLs or remote portals (Chrome Remote Desktop, Tailscale, RustDesk). You can coordinate alerts, vibration pings, URL launches, or clipboard pushes across connected devices inside CTRL.',
    howToSteps: [
      'Open Core Systems -> Device Control to register a local companion agent or remote portal.',
      'Use invite enrollment links when connecting consenting remote devices.',
      'Connected devices report live status and execute authorized CTRL actions in real time.',
    ],
    actionType: 'navigate',
    actionTarget: 'systems',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-automation',
    conceptTitle: 'Automation Workflows, Schedules & Triggers',
    domain: 'Automation',
    conceptTags: [
      'automate',
      'automation',
      'workflow',
      'schedule',
      'interval',
      'timer',
      'trigger',
      'notification',
      'webhook',
      'repeat',
      'auto',
    ],
    corePrinciple:
      'Deterministic multi-step workflows eliminate repetitive manual tasks while keeping execution auditable.',
    explanation:
      'CTRL Automation supports Manual, Interval (every 5/15/30/60 minutes while CTRL is open), and On-Session-Start triggers. Each workflow chains real actions: creating tasks, saving quick notes, pushing clipboard snippets, sending desktop notifications, opening web connectors, probing HTTPS webhooks, or pinging device agents.',
    howToSteps: [
      'Open Automation and click Create Workflow.',
      'Choose Manual Approval, Interval Schedule, or On Session Start.',
      'Chain steps together and review execution results in the step report and Monitoring log.',
    ],
    actionType: 'navigate',
    actionTarget: 'automation',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-security-vault',
    conceptTitle: 'Cyber Vault & Client-Side AES-256-GCM Encryption',
    domain: 'Security',
    conceptTags: [
      'vault',
      'encrypt',
      'encryption',
      'aes',
      'gcm',
      'decrypt',
      'password',
      'secret',
      'passphrase',
      'lock',
      'mehfooz',
      'chabi',
      'security',
    ],
    corePrinciple:
      'Sensitive credentials should be encrypted inside the browser with a user-held passphrase so plaintext never rests on disk.',
    explanation:
      'In Security Vault, adding an optional passphrase derives a 256-bit AES-GCM key via PBKDF2 (100,000 SHA-256 iterations) with a fresh salt and IV before storing ciphertext. Decrypted text stays strictly in memory until locked again.',
    howToSteps: [
      'Open Security -> Security Vault and click Add New Item.',
      'Enter your secret and supply an AES-256-GCM Passphrase before saving.',
      'Click Decrypt with your passphrase whenever you need to view or copy the entry.',
    ],
    actionType: 'navigate',
    actionTarget: 'security',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-threat-lab',
    conceptTitle: 'Threat Analyzer, Security Audit, URL Inspector & Cyber Labs',
    domain: 'Security',
    conceptTags: [
      'threat',
      'audit',
      'scan',
      'phishing',
      'url',
      'link',
      'hash',
      'sha256',
      'base64',
      'cyber',
      'hack',
      'defense',
      'learn',
      'course',
      'hygiene',
    ],
    corePrinciple:
      'Proactive defensive hygiene—checking links before clicking, auditing 2FA/password reuse, and learning defensive fundamentals—stops most breaches early.',
    explanation:
      'Security -> Threat & Crypto Lab computes a live Hygiene Score across your accounts, Vault, and device endpoints, inspects suspicious URLs for script schemes, raw IPs, punycode lookalikes, and redirect traps, and provides built-in SHA-256 + Base64 tools. Cyber Defense Labs offers hands-on defensive modules and quizzes.',
    howToSteps: [
      'Open Security -> Threat & Crypto Lab to review every high/medium posture finding.',
      'Paste any unfamiliar URL into the Threat Inspector before opening it.',
      'Complete Cyber Defense Labs modules to sharpen practical defense skills.',
    ],
    actionType: 'run-audit',
    actionTarget: 'security',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-monitoring-data',
    conceptTitle: 'Monitoring, Data Intelligence & JSON Workspace Backup',
    domain: 'Monitoring & Data',
    conceptTags: [
      'monitor',
      'monitoring',
      'health',
      'analytics',
      'chart',
      'visual',
      'data',
      'alert',
      'log',
      'backup',
      'export',
      'import',
      'restore',
      'json',
    ],
    corePrinciple:
      'Observability turns raw workspace activity into clear completion rates, posture trends, and portable recovery snapshots.',
    explanation:
      'CTRL Monitoring aggregates task/milestone progress, 2FA coverage, 5-pillar audit logs, and device health checks into clean visualizations and alerts. You can export your entire CTRL workspace to JSON or restore it anytime.',
    howToSteps: [
      'Open Monitoring to view Task, Milestone, 2FA, and Security Score analytics.',
      'Click Export JSON regularly to download an offline snapshot of your workspace.',
      'Use Fleet Health Check to probe configured device agents in real time.',
    ],
    actionType: 'navigate',
    actionTarget: 'monitoring',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-developer-apis',
    conceptTitle: 'Developer Ecosystem, Connectors & SSRF-Safe API Probe',
    domain: 'Developer APIs',
    conceptTags: [
      'api',
      'developer',
      'connector',
      'webhook',
      'rest',
      'endpoint',
      'node',
      'probe',
      'integration',
      'ssrf',
      'code',
    ],
    corePrinciple:
      'Integrating external APIs cleanly requires strict URL validation, DNS/IP private-range blocking (SSRF protection), and latency observability.',
    explanation:
      'Under Core Systems -> Developer & APIs, you can inspect live Node.js backend capabilities, register REST or Webhook connectors, test local endpoints (127.0.0.1) directly from the browser, and test public https:// endpoints safely through the authenticated server probe.',
    howToSteps: [
      'Open Core Systems -> Developer & APIs.',
      'Add a REST API, Webhook, or Local AI connector URL.',
      'Click Test Connection to inspect HTTP status, latency, and response preview.',
    ],
    actionType: 'navigate',
    actionTarget: 'systems',
    source: 'built-in',
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'builtin-app-security-pin',
    conceptTitle: 'App Security PIN Lock & Re-Entry Gate',
    domain: 'Security',
    conceptTags: [
      'pin',
      'passcode',
      'lock',
      'unlock',
      'entry',
      'enter',
      're-enter',
      'screen',
      'dobara',
      'lagao',
      'lagaye',
      'band',
      'security pin',
    ],
    corePrinciple:
      'A device-scoped App Security PIN ensures nobody who opens your browser or phone can enter your CTRL workspace without your personal verification code.',
    explanation:
      'CTRL lets you configure a custom 4-to-8 digit App Security PIN inside Account Info & Security Settings. Every time you reopen or refresh CTRL—or click Lock Now from the top account menu—the workspace stays protected behind the PIN lock screen without storing your password.',
    howToSteps: [
      'Open Account Menu -> Account Info (or Profile & Security Settings).',
      'Set or update your App Security PIN (4 to 8 digits) and save.',
      'Use Lock Now anytime to test or lock the workspace immediately before stepping away.',
    ],
    actionType: 'navigate',
    actionTarget: 'security',
    source: 'built-in',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    id: 'builtin-multi-account-info',
    conceptTitle: 'Multi-Account Device Switcher & Editable Account Info',
    domain: 'Accounts & Email',
    conceptTags: [
      'multi',
      'multiple',
      'switch',
      'switcher',
      'account info',
      'profile',
      'name',
      'pic',
      'photo',
      'avatar',
      'gmail',
      'password',
      'change',
      'edit',
      'purane',
      'existing',
    ],
    corePrinciple:
      'One device can host multiple isolated CTRL accounts while keeping passwords and tokens strictly in Firebase Auth—never exposed in local storage.',
    explanation:
      'On the login screen, switch between Accounts on This Device, sign in to an existing account with Gmail & Password, or sign in with Google. Inside the workspace, Account Info lets you edit your profile picture, display name, email, password (with re-authentication), and Security PIN.',
    howToSteps: [
      'Click your avatar in the top bar and open Account Info to inspect or edit name, photo, email, password, or PIN.',
      'Click Switch / Add Account to log into another Gmail or Email/Password account on the same device.',
      'Each account keeps its own isolated local workspace snapshot cleanly separated.',
    ],
    actionType: 'navigate',
    actionTarget: 'comms',
    source: 'built-in',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    id: 'builtin-consented-companion-modes',
    conceptTitle: 'Desktop Mode, Mobile Mode & Consented Laptop-Phone Pairing',
    domain: 'Device Control',
    conceptTags: [
      'desktop mode',
      'mobile mode',
      'confirm',
      'confirmation',
      'popup',
      '6-digit',
      'pin',
      'pair',
      'pairing',
      'connect',
      'disconnect',
      'laptop',
      'mbl',
      'consent',
      'kisi',
      'apni',
    ],
    corePrinciple:
      'CTRL automatically adapts between Desktop Mode and Mobile Mode and requires an owner command, explicit confirmation popup, and 6-digit PIN before pairing devices.',
    explanation:
      'From your admin account, select your registered laptop or companion device and send a direct connect request without sharing public invite links. The target device shows a clear Confirmation Popup and requires a time-limited 6-digit verification PIN. Both sides can lock or disconnect instantly at any moment.',
    howToSteps: [
      'Open CTRL on your laptop (Desktop Mode) and your phone (Mobile Mode) with your account.',
      'Send a pairing command from the admin controller to your registered target device.',
      'Accept the Confirmation Popup on the target device and verify the 6-digit PIN to activate the live session.',
    ],
    actionType: 'navigate',
    actionTarget: 'systems',
    source: 'built-in',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    id: 'builtin-totp-vault-storage',
    conceptTitle: 'Where to Save Accounts, Passwords & 2FA TOTP Safely',
    domain: 'Security',
    conceptTags: [
      'save',
      'store',
      'kaha',
      'rakh',
      'rakhe',
      'totp',
      '2fa',
      'authenticator',
      'code',
      'otp',
      'credentials',
      'safe',
      'accounts',
      'passwords',
    ],
    corePrinciple:
      'Never store passwords in plain text notes; combine CTRL Accounts Registry, AES-256-GCM Security Vault, and built-in TOTP 2FA codes.',
    explanation:
      'CTRL gives you a dedicated place to save accounts and secrets safely: register services and 2FA status in Accounts & Email, encrypt sensitive passwords/API keys client-side with AES-256-GCM in Security Vault, generate live 6-digit TOTP codes, and lock everything behind your App Security PIN.',
    howToSteps: [
      'Store sensitive logins and recovery keys inside Security -> Security Vault with a strong AES-256-GCM passphrase.',
      'Add TOTP secrets to CTRL Authenticator so 2FA codes stay ready without third-party clutter.',
      'Export periodic JSON backups from Monitoring & Data for offline disaster recovery.',
    ],
    actionType: 'navigate',
    actionTarget: 'security',
    source: 'built-in',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    id: 'builtin-iot-webssh-seo',
    conceptTitle: 'MQTT IoT Telemetry, Web-SSH Console & Public Discovery',
    domain: 'Automation',
    conceptTags: [
      'iot',
      'mqtt',
      'sensor',
      'broker',
      'ssh',
      'webssh',
      'linux',
      'terminal',
      'telemetry',
      'seo',
      'sitemap',
      'google',
    ],
    corePrinciple:
      'Real-time MQTT telemetry, browser Web-SSH administration, and scheduled webhooks operate seamlessly across Desktop and Mobile Mode under owner-only permissions.',
    explanation:
      'Connect authorized MQTT brokers over WebSockets to subscribe to sensor topics and publish validated control commands, administer Linux hosts via browser Web-SSH, and expose dedicated search-ready documentation pages (/iot-control, /automation-webhooks, /remote-device-control, /save-accounts-safely) on your CTRL deployment.',
    howToSteps: [
      'Configure your authorized MQTT broker or Web-SSH host inside Core Systems.',
      'Pair telemetry events or health checks with Automation Webhooks for scheduled alerts.',
      'Inspect live responses and logs directly inside Monitoring & Data.',
    ],
    actionType: 'navigate',
    actionTarget: 'automation',
    source: 'built-in',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
];

// Semantic synonym & Roman-Urdu concept clusters
const CONCEPT_CLUSTERS: Record<string, string[]> = {
  security: [
    'security',
    'secure',
    'cyber',
    'cybersecurity',
    'hack',
    'hacking',
    'protect',
    'defense',
    'mehfooz',
    'bachao',
    'threat',
    'phishing',
    'vulnerability',
    'breach',
    'attack',
    'audit',
    'hygiene',
    'scan',
    'pin',
    'passcode',
  ],
  encryption: [
    'encrypt',
    'encryption',
    'decrypt',
    'aes',
    'gcm',
    'vault',
    'password',
    'passphrase',
    'secret',
    'lock',
    'chabi',
    'hash',
    'sha256',
    'crypto',
    'base64',
    'save',
    'rakh',
    'rakhe',
    'kaha',
    'totp',
    'authenticator',
  ],
  devices: [
    'device',
    'devices',
    'mobile',
    'phone',
    'mbl',
    'android',
    'pc',
    'computer',
    'laptop',
    'desktop',
    'server',
    'windows',
    'linux',
    'mac',
    'remote',
    'control',
    'fleet',
    'invite',
    'enroll',
    'agent',
    'confirm',
    'popup',
    'pair',
    'pairing',
    'disconnect',
    'ssh',
    'webssh',
  ],
  automation: [
    'automate',
    'automation',
    'workflow',
    'workflows',
    'schedule',
    'scheduled',
    'timer',
    'interval',
    'trigger',
    'auto',
    'automatic',
    'repeat',
    'notification',
    'khud',
    'iot',
    'mqtt',
    'sensor',
    'webhook',
  ],
  projects: [
    'project',
    'projects',
    'milestone',
    'milestones',
    'deadline',
    'plan',
    'planning',
    'kaam',
    'progress',
    'deliverable',
    'overdue',
  ],
  comms: [
    'account',
    'accounts',
    'email',
    'emails',
    'mail',
    'gmail',
    '2fa',
    'twofactor',
    'login',
    'hisab',
    'template',
    'draft',
    'send',
    'profile',
    'photo',
    'pic',
    'switch',
    'multiple',
  ],
  monitoring: [
    'monitor',
    'monitoring',
    'health',
    'status',
    'analytics',
    'data',
    'chart',
    'graph',
    'visual',
    'alert',
    'alerts',
    'log',
    'logs',
    'backup',
    'export',
    'import',
    'restore',
  ],
  developer: [
    'api',
    'apis',
    'developer',
    'dev',
    'webhook',
    'rest',
    'endpoint',
    'connector',
    'integrate',
    'integration',
    'probe',
    'json',
    'code',
    'build',
    'extend',
    'seo',
    'sitemap',
  ],
  intelligence: [
    'ctrl',
    'mind',
    'brain',
    'ai',
    'intelligent',
    'intelligence',
    'smart',
    'vision',
    'mission',
    'pillar',
    'pillars',
    'prompt',
    'ollama',
    'task',
    'tasks',
    'note',
    'notes',
    'command',
    'soch',
  ],
};

function stemToken(token: string): string {
  let t = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (t.length <= 3) return t;
  if (t.endsWith('ations')) return t.slice(0, -6);
  if (t.endsWith('ation')) return t.slice(0, -5);
  if (t.endsWith('ments')) return t.slice(0, -5);
  if (t.endsWith('ment')) return t.slice(0, -4);
  if (t.endsWith('ings')) return t.slice(0, -4);
  if (t.endsWith('ing')) return t.slice(0, -3);
  if (t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.endsWith('ed') && t.length > 4) return t.slice(0, -2);
  if (t.endsWith('es') && t.length > 4) return t.slice(0, -2);
  if (t.endsWith('s') && t.length > 3 && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

function tokenizeAndExpand(text: string): {
  rawTokens: string[];
  stemmed: Set<string>;
  clusters: Set<string>;
} {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9-]+/g)
    .filter((w) => w.length >= 2);
  const stemmed = new Set<string>();
  const clusters = new Set<string>();

  for (const w of words) {
    stemmed.add(w);
    stemmed.add(stemToken(w));
    for (const [clusterName, synonyms] of Object.entries(CONCEPT_CLUSTERS)) {
      if (synonyms.includes(w) || synonyms.some((s) => stemToken(s) === stemToken(w))) {
        clusters.add(clusterName);
      }
    }
  }

  return { rawTokens: words, stemmed, clusters };
}

function detectIntent(text: string): {
  isGreeting: boolean;
  isRomanUrdu: boolean;
  wantsStatus: boolean;
  wantsHowTo: boolean;
  wantsWhyConcept: boolean;
  wantsExecution: boolean;
  executionKind?: 'task' | 'note' | 'project' | 'audit' | 'open';
  executionText?: string;
} {
  const lower = text.trim().toLowerCase();

  const isGreeting =
    /^(hi|hello|hey|salam|assalam|aoa|yo|greetings|good\s+(morning|evening|afternoon))[\s!.,]*$/i.test(
      lower
    );

  const isRomanUrdu =
    /\b(yar|kya|kaise|kaha|kahan|mera|meri|mere|apne|apna|apni|btao|batao|banao|samjhao|krna|karna|karen|rakh|rakhe|rakho|hota|hoti|chahiye|chaye|lagao|lagaye|chala|kholo|dikhao|hisab|mehfooz|kyun|matlb|matlab|waghera|sath)\b/i.test(
      lower
    );

  const wantsStatus =
    /\b(status|summary|overview|score|kitne|kitni|how many|my workspace|mere|alerts?|report|posture)\b/i.test(
      lower
    );

  const wantsHowTo =
    /\b(how|kaise|tareeqa|steps|guide|use|setup|configure|chala|banaye|banao|karna|karen|kaha|rakh|rakhe|lagao|lagaye)\b/i.test(
      lower
    );

  const wantsWhyConcept =
    /\b(why|kyun|what is|kya hai|concept|principle|reason|meaning|matlab|explain|samjhao|benefit|faida)\b/i.test(
      lower
    );

  if (/^(add|create|make|banao)\s+(a\s+)?task[:\s]+/i.test(lower)) {
    return {
      isGreeting,
      isRomanUrdu,
      wantsStatus,
      wantsHowTo,
      wantsWhyConcept,
      wantsExecution: true,
      executionKind: 'task',
      executionText: text
        .trim()
        .replace(/^(add|create|make|banao)\s+(a\s+)?task[:\s]+/i, '')
        .trim(),
    };
  }

  if (/^(save|add|create|likho)\s+(a\s+)?note[:\s]+/i.test(lower)) {
    return {
      isGreeting,
      isRomanUrdu,
      wantsStatus,
      wantsHowTo,
      wantsWhyConcept,
      wantsExecution: true,
      executionKind: 'note',
      executionText: text
        .trim()
        .replace(/^(save|add|create|likho)\s+(a\s+)?note[:\s]+/i, '')
        .trim(),
    };
  }

  if (/^(create|new|start|banao)\s+(a\s+)?project[:\s]+/i.test(lower)) {
    return {
      isGreeting,
      isRomanUrdu,
      wantsStatus,
      wantsHowTo,
      wantsWhyConcept,
      wantsExecution: true,
      executionKind: 'project',
      executionText: text
        .trim()
        .replace(/^(create|new|start|banao)\s+(a\s+)?project[:\s]+/i, '')
        .trim(),
    };
  }

  if (/\b(run audit|scan security|security scan|check security)\b/i.test(lower)) {
    return {
      isGreeting,
      isRomanUrdu,
      wantsStatus,
      wantsHowTo,
      wantsWhyConcept,
      wantsExecution: true,
      executionKind: 'audit',
    };
  }

  const wantsExecution =
    /^(open|go to|show|launch|kholo|dikhao)\s+/i.test(lower);

  return {
    isGreeting,
    isRomanUrdu,
    wantsStatus,
    wantsHowTo,
    wantsWhyConcept,
    wantsExecution,
    executionKind: wantsExecution ? 'open' : undefined,
  };
}

function scoreSkillAgainstQuery(
  skill: MindSkill,
  queryTokens: ReturnType<typeof tokenizeAndExpand>,
  activeContextClusters: Set<string>,
  isFollowUp: boolean
): number {
  const skillText = [
    skill.conceptTitle,
    skill.domain,
    skill.conceptTags.join(' '),
    skill.corePrinciple,
    skill.explanation,
  ].join(' ');
  const skillTokens = tokenizeAndExpand(skillText);

  let score = 0;

  // 1. Semantic concept cluster alignment (strongest conceptual signal)
  for (const cluster of queryTokens.clusters) {
    if (skillTokens.clusters.has(cluster)) {
      score += 6;
    }
  }

  // 2. Direct & stemmed token hits in title & concept tags (high weight)
  const titleTagTokens = tokenizeAndExpand(
    `${skill.conceptTitle} ${skill.conceptTags.join(' ')}`
  );
  for (const tok of queryTokens.stemmed) {
    if (tok.length < 3) continue;
    if (titleTagTokens.stemmed.has(tok)) {
      score += 4.5;
    } else if (skillTokens.stemmed.has(tok)) {
      score += 2;
    }
  }

  // 3. Conversation context continuity for follow-ups ("tell me more", "steps batao")
  if (isFollowUp && activeContextClusters.size > 0) {
    for (const ctxCluster of activeContextClusters) {
      if (skillTokens.clusters.has(ctxCluster)) {
        score += 4;
      }
    }
  }

  // 4. Slight preference for admin-trained / community-promoted skills when tied
  if (score > 0 && skill.source !== 'built-in') {
    score += 1.25;
  }

  return score;
}

const DOMAIN_TO_SECTION: Record<MindDomain, NavSection> = {
  'Core Platform': 'dashboard',
  Projects: 'projects',
  'Accounts & Email': 'comms',
  'Device Control': 'systems',
  Automation: 'automation',
  Security: 'security',
  'Monitoring & Data': 'monitoring',
  'Developer APIs': 'systems',
  'General Knowledge': 'mind',
  'Community Learned': 'mind',
};

// Safe quality filter so CTRL Mind learns genuinely informative knowledge, not spam/secrets/small-talk
export function evaluateInsightCandidate(
  rawText: string,
  recentTopics: string[]
): {
  topic: string;
  insightText: string;
  concepts: string[];
  qualityReason: string;
} | null {
  const trimmed = rawText.trim();
  const explicitTeach = /^(teach\s+ctrl|remember\s+that|note\s+that|learn\s+this|tip:|insight:)[:\s]+/i.test(
    trimmed
  );
  const cleaned = trimmed
    .replace(
      /^(teach\s+ctrl|remember\s+that|note\s+that|learn\s+this|tip:|insight:)[:\s]+/i,
      ''
    )
    .trim();

  // Basic length & character sanity checks
  if (cleaned.length < (explicitTeach ? 20 : 42) || cleaned.length > 550) {
    return null;
  }

  // Never learn pure questions or command lookups
  if (
    !explicitTeach &&
    (cleaned.endsWith('?') ||
      /^(what|why|how|who|when|where|can you|kya|kyun|kaise|batao|show|open)\b/i.test(
        cleaned
      ))
  ) {
    return null;
  }

  // Block HTML/script injection or sensitive secrets/credentials
  if (
    /<script|<\/|javascript:|onerror=|onload=/i.test(cleaned) ||
    /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|-----BEGIN\s|bearer\s+[a-z0-9._-]{15,}|password\s*(is|:|=)\s*\S+)/i.test(
      cleaned
    )
  ) {
    return null;
  }

  // Word diversity check (avoid "aaaaa" or spam repetition)
  const words = cleaned.toLowerCase().split(/\s+/).filter(Boolean);
  const uniqueWords = new Set(words);
  if (words.length < 6 || uniqueWords.size / words.length < 0.5) {
    return null;
  }

  // Must carry informative/conceptual substance or explicit teaching intent
  const hasInformativeSignal =
    explicitTeach ||
    /\b(because|therefore|means|helps|prevents|improves|always|never|should|best practice|concept|architecture|workflow|encryption|backup|2fa|security|device|api|matlab|faida|zaroori|hota hai|chahiye)\b/i.test(
      cleaned
    );
  if (!hasInformativeSignal) {
    return null;
  }

  const expanded = tokenizeAndExpand(cleaned);
  const concepts = Array.from(expanded.clusters);
  const topicWords = words
    .filter((w) => w.length >= 4 && !/^(that|this|with|from|your|have|will|they|when|what|always|never|should)$/.test(w))
    .slice(0, 4);

  const topic =
    concepts.length > 0
      ? `${concepts[0].charAt(0).toUpperCase()}${concepts[0].slice(1)} Insight`
      : topicWords.join(' ') || 'Operator Knowledge';

  // Skip near-identical duplicate of something captured in this session
  const normalizedKey = cleaned.toLowerCase().slice(0, 60);
  if (recentTopics.includes(normalizedKey)) {
    return null;
  }

  return {
    topic,
    insightText: cleaned,
    concepts: concepts.length > 0 ? concepts : topicWords,
    qualityReason: explicitTeach
      ? 'Explicitly taught concept during conversation'
      : 'Substantive informative insight detected from dialogue',
  };
}

function buildThoughtTrace(params: {
  trimmedQuery: string;
  intent: ReturnType<typeof detectIntent>;
  queryTokens: ReturnType<typeof tokenizeAndExpand>;
  skillsCount: number;
  workspace: MindWorkspaceContext;
  primary?: MindSkill;
  secondary?: MindSkill | null;
  isFollowUp: boolean;
}): string[] {
  const {
    trimmedQuery,
    intent,
    queryTokens,
    skillsCount,
    workspace,
    primary,
    secondary,
    isFollowUp,
  } = params;

  const shortPrompt =
    trimmedQuery.length > 46
      ? `${trimmedQuery.slice(0, 46)}...`
      : trimmedQuery;
  const clusterList = Array.from(queryTokens.clusters);
  const langLabel = intent.isRomanUrdu ? 'Roman-Urdu / English' : 'English';

  if (intent.isGreeting) {
    return [
      `Detecting ${langLabel} greeting for ${workspace.operatorName}...`,
      `Reading live CTRL workspace (${workspace.projectsCount} projects, ${workspace.accountsCount} accounts, Security ${workspace.analytics.securityScore}/100)...`,
      'Preparing interactive CTRL Mind briefing...',
    ];
  }

  if (intent.wantsExecution && intent.executionKind && intent.executionKind !== 'open') {
    return [
      `Parsing operational command (${intent.executionKind}) from "${shortPrompt}"...`,
      'Verifying target CTRL module and safety guardrails...',
      'Preparing one-click execution plan...',
    ];
  }

  if (intent.wantsStatus && !primary) {
    return [
      `Collecting live metrics across ${workspace.projectsCount} projects, ${workspace.accountsCount} accounts, and ${workspace.devicesCount} devices...`,
      `Evaluating Vault encryption (${workspace.encryptedVaultCount}/${workspace.vaultCount}) and 2FA posture (${workspace.analytics.twoFactorCoveragePct}%)...`,
      'Synthesizing CTRL workspace status summary...',
    ];
  }

  if (!primary) {
    return [
      `Analyzing ${langLabel} prompt "${shortPrompt}"...`,
      `Scanning ${skillsCount} trained & built-in skills across ${clusterList.length > 0 ? clusterList.join(', ') : 'general domains'}...`,
      'Checking live workspace telemetry for closest contextual guidance...',
    ];
  }

  const steps: string[] = [
    `Understanding ${langLabel} query (${clusterList.length > 0 ? clusterList.slice(0, 3).join(', ') : primary.domain})...`,
    `Matching "${primary.conceptTitle}" across ${skillsCount} CTRL Mind skills${isFollowUp ? ' (continuing active thread)' : ''}...`,
  ];

  if (secondary) {
    steps.push(
      `Linking cross-domain insight from ${secondary.domain} (${secondary.conceptTitle})...`
    );
  } else {
    steps.push(
      `Reading live ${primary.domain} metrics (Security ${workspace.analytics.securityScore}/100 · ${workspace.devicesCount} devices · ${workspace.workflowsCount} workflows)...`
    );
  }

  steps.push(
    intent.isRomanUrdu
      ? 'Composing clear bilingual explanation & next step...'
      : 'Synthesizing structured explanation & actionable next step...'
  );

  return steps;
}

export function reasonWithCtrlMind(params: {
  query: string;
  skills: MindSkill[];
  workspace: MindWorkspaceContext;
  conversationConcepts: string[];
  recentLearnedKeys: string[];
  captureLearning: boolean;
}): MindReasoningResult {
  const {
    query,
    skills,
    workspace,
    conversationConcepts,
    recentLearnedKeys,
    captureLearning,
  } = params;

  const trimmed = query.trim();
  const intent = detectIntent(trimmed);
  const queryTokens = tokenizeAndExpand(trimmed);
  const activeContextClusters = new Set(conversationConcepts);
  const isFollowUp =
    queryTokens.rawTokens.length <= 6 &&
    /\b(that|it|this|more|steps|details|iske|iska|isko|uske|uska|how|explain)\b/i.test(
      trimmed
    );

  // Check if the user shared useful knowledge worth learning
  const learnedCandidate = captureLearning
    ? evaluateInsightCandidate(trimmed, recentLearnedKeys) || undefined
    : undefined;

  // 1. Greeting response with live workspace briefing
  if (intent.isGreeting) {
    const pendingTasks = workspace.tasksTotal - workspace.tasksCompleted;
    const greetingIntro = intent.isRomanUrdu
      ? `Walikum Assalam ${workspace.operatorName}! Main CTRL Mind hoon — aap ke CTRL workspace ka intelligence core.`
      : `Salam ${workspace.operatorName}. I am CTRL Mind — your conceptual intelligence core for the CTRL platform.`;
    return {
      replyText: `${greetingIntro}\n\nRight now your workspace holds ${pendingTasks} open task(s), ${workspace.projectsCount} project(s), ${workspace.accountsCount} tracked account(s), and a ${workspace.analytics.securityScore}/100 Security Posture Score.\n\nAsk me in English or Roman Urdu how any part of CTRL works, ask about your live status, give me an action like "create task ...", or teach me new principles with "Teach CTRL: ...".`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Core Platform'],
      suggestedAction: {
        label: 'Open Command Center',
        actionType: 'navigate',
        actionTarget: 'dashboard',
      },
    };
  }

  // 2. Direct creation commands inside CTRL Mind chat
  if (intent.wantsExecution && intent.executionKind === 'task' && intent.executionText) {
    const taskLead = intent.isRomanUrdu
      ? `Samajh aa gaya. "${intent.executionText}" ko task bana diya hai — neeche Execute dabaye taake Today's Tasks me add ho jaye.`
      : `Understood. I parsed "${intent.executionText}" as an operational task. Click Execute below to add it directly to Today's Tasks and record it in CTRL Monitoring.`;
    return {
      replyText: taskLead,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Core Platform', 'Tasks'],
      suggestedAction: {
        label: `Add Task: "${intent.executionText.slice(0, 32)}"`,
        actionType: 'create-task',
        actionTarget: intent.executionText,
      },
    };
  }

  if (intent.wantsExecution && intent.executionKind === 'note' && intent.executionText) {
    return {
      replyText: intent.isRomanUrdu
        ? `Theek hai. "${intent.executionText}" ko Quick Notes me save karne ke liye neeche button dabaye.`
        : `Got it. Ready to store "${intent.executionText}" into your Quick Notes log.`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Core Platform', 'Notes'],
      suggestedAction: {
        label: 'Save to Quick Notes',
        actionType: 'create-note',
        actionTarget: intent.executionText,
      },
    };
  }

  if (intent.wantsExecution && intent.executionKind === 'project' && intent.executionText) {
    return {
      replyText: intent.isRomanUrdu
        ? `Project "${intent.executionText}" milestone tracking ke saath shuru karne ke liye neeche click karein.`
        : `Ready to initialize project "${intent.executionText}" with milestone tracking in the Projects workspace.`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Projects'],
      suggestedAction: {
        label: `Create Project "${intent.executionText.slice(0, 28)}"`,
        actionType: 'create-project',
        actionTarget: intent.executionText,
      },
    };
  }

  if (intent.wantsExecution && intent.executionKind === 'audit') {
    const alertSummary =
      workspace.analytics.alerts.length > 0
        ? `Currently detecting ${workspace.analytics.alerts.length} posture alert(s), starting with: ${workspace.analytics.alerts[0].message}.`
        : 'No critical workspace alerts detected right now.';
    return {
      replyText: `Your live CTRL Security Posture Score is ${workspace.analytics.securityScore}/100 (2FA coverage: ${workspace.analytics.twoFactorCoveragePct}%, encrypted Vault entries: ${workspace.encryptedVaultCount}/${workspace.vaultCount}).\n\n${alertSummary}\n\nOpen Threat & Crypto Lab to inspect full findings, check suspicious URLs, or compute SHA-256 hashes.`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Security', 'Threat & Crypto Lab'],
      primaryDomain: 'Security',
      suggestedAction: {
        label: 'Open Threat & Crypto Lab',
        actionType: 'run-audit',
        actionTarget: 'security',
      },
    };
  }

  // 3. Pure workspace status query without specific skill focus
  if (intent.wantsStatus && queryTokens.clusters.size === 0) {
    const openTasks = workspace.tasksTotal - workspace.tasksCompleted;
    const alertLine =
      workspace.analytics.alerts.length > 0
        ? `Active alerts (${workspace.analytics.alerts.length}): ${workspace.analytics.alerts.map((a) => a.message).join(' | ')}`
        : 'No active workspace warnings.';
    return {
      replyText: `Live CTRL Workspace Summary for ${workspace.operatorName}:\n• Tasks: ${workspace.tasksCompleted}/${workspace.tasksTotal} completed (${openTasks} open)\n• Projects: ${workspace.projectsCount} tracked (${workspace.analytics.milestoneCompletionPct}% milestones done)\n• Accounts & Emails: ${workspace.accountsCount} accounts (${workspace.analytics.twoFactorCoveragePct}% 2FA) · ${workspace.emailsCount} emails\n• Security Vault: ${workspace.vaultCount} entries (${workspace.encryptedVaultCount} AES-256-GCM encrypted) · Hygiene Score ${workspace.analytics.securityScore}/100\n• Core Systems & Automation: ${workspace.devicesCount} devices · ${workspace.workflowsCount} workflows · ${workspace.connectorsCount} API connectors\n\n${alertLine}`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Monitoring & Data', 'Core Platform'],
      primaryDomain: 'Monitoring & Data',
      suggestedAction: {
        label: 'Open Monitoring & Analytics',
        actionType: 'navigate',
        actionTarget: 'monitoring',
      },
    };
  }

  // 4. Score all Skills (built-in + Admin-trained + Community-promoted)
  const ranked = skills
    .map((skill) => ({
      skill,
      score: scoreSkillAgainstQuery(
        skill,
        queryTokens,
        activeContextClusters,
        isFollowUp
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  // If user shared a good informative insight and didn't match a specific question
  if (learnedCandidate && ranked.length === 0) {
    return {
      replyText: `That is a genuinely useful principle (${learnedCandidate.topic}). I have analyzed and saved this insight into CTRL Mind's conceptual memory.\n\nIf you want to connect this insight to a CTRL module—like Security Vault, Automation, or Projects—tell me how you'd like to apply it.`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: learnedCandidate.concepts,
      learnedCandidate,
    };
  }

  if (ranked.length === 0) {
    const fallbackIntro = intent.isRomanUrdu
      ? `Main ne aap ka sawal samjha, lekin "${trimmed}" ke liye abhi CTRL Mind me koi specific trained skill map nahi hai.`
      : `I understand your input conceptually, though I don't have a specific skill mapped closely to "${trimmed}" yet.`;
    return {
      replyText: `${fallbackIntro}\n\nHere is what I can reason over and coordinate right now:\n• Your live CTRL workspace (Tasks, Projects, Accounts/2FA, Cyber Vault, Security PIN, Multi-Account Info, Consented Laptop/Mobile Pairing, Automation, MQTT IoT, Web-SSH, APIs)\n• Security concepts (AES-256-GCM encryption, TOTP 2FA codes, threat posture, URL inspection)\n\nTry asking in English or Roman Urdu (e.g. "apne accounts kaha save rakhe?" or "laptop aur mobile kaise connect kre?"), or teach me with "Teach CTRL: ...".`,
      thinkingSteps: buildThoughtTrace({
        trimmedQuery: trimmed,
        intent,
        queryTokens,
        skillsCount: skills.length,
        workspace,
        isFollowUp,
      }),
      matchedConcepts: ['Core Platform'],
    };
  }

  const primary = ranked[0].skill;
  const secondary =
    ranked[1] && ranked[1].score >= ranked[0].score * 0.55 && ranked[1].skill.domain !== primary.domain
      ? ranked[1].skill
      : null;

  const thinkingSteps = buildThoughtTrace({
    trimmedQuery: trimmed,
    intent,
    queryTokens,
    skillsCount: skills.length,
    workspace,
    primary,
    secondary,
    isFollowUp,
  });

  // Build dynamic conceptual synthesis tailored to the user's question angle & live CTRL state
  const parts: string[] = [];

  if (intent.isRomanUrdu) {
    parts.push(
      `Aap ke sawal ke mutabiq CTRL ka relevant module **${primary.domain}** (${primary.conceptTitle}) hai:`
    );
  }

  if (intent.wantsWhyConcept) {
    parts.push(`**${primary.conceptTitle}** — ${primary.corePrinciple}`);
    parts.push(primary.explanation);
  } else if (intent.wantsHowTo) {
    parts.push(`**${primary.conceptTitle}**\n${primary.explanation}`);
    if (primary.howToSteps.length > 0) {
      parts.push(
        `${intent.isRomanUrdu ? 'CTRL me istemal karne ka tareeqa:' : 'How to apply this inside CTRL:'}\n${primary.howToSteps
          .map((step, idx) => `${idx + 1}. ${step}`)
          .join('\n')}`
      );
    }
  } else {
    parts.push(`**${primary.conceptTitle}**\n${primary.corePrinciple}\n\n${primary.explanation}`);
    if (primary.howToSteps.length > 0 && primary.source !== 'built-in') {
      parts.push(
        `Key workflow:\n${primary.howToSteps
          .map((step, idx) => `${idx + 1}. ${step}`)
          .join('\n')}`
      );
    }
  }

  // Synthesize cross-domain link if query spans two concepts
  if (secondary) {
    parts.push(
      `Connected Concept (${secondary.domain}): ${secondary.conceptTitle} — ${secondary.corePrinciple}`
    );
  }

  // Inject real live workspace relevance
  if (primary.domain === 'Security') {
    parts.push(
      `Your live posture: Security Score ${workspace.analytics.securityScore}/100 · ${workspace.encryptedVaultCount}/${workspace.vaultCount} Vault items AES-256-GCM encrypted · ${workspace.analytics.twoFactorCoveragePct}% accounts with 2FA.`
    );
  } else if (primary.domain === 'Projects') {
    parts.push(
      `Your live projects: ${workspace.projectsCount} total · ${workspace.analytics.milestoneCompletionPct}% milestones completed.`
    );
  } else if (primary.domain === 'Accounts & Email') {
    parts.push(
      `Your live registry: ${workspace.accountsCount} tracked account(s) (${workspace.analytics.twoFactorCoveragePct}% 2FA enabled) · ${workspace.emailsCount} email item(s).`
    );
  } else if (primary.domain === 'Device Control') {
    parts.push(
      `Your live fleet: ${workspace.devicesCount} registered device(s) in Core Systems.`
    );
  } else if (primary.domain === 'Automation') {
    parts.push(
      `Your live automation: ${workspace.workflowsCount} configured workflow(s) across manual, interval, and session-start triggers.`
    );
  } else if (primary.domain === 'Monitoring & Data') {
    parts.push(
      `Your live telemetry: ${workspace.analytics.taskCompletionPct}% tasks completed · ${workspace.analytics.alerts.length} active alert(s).`
    );
  } else if (primary.domain === 'Developer APIs') {
    parts.push(
      `Your live API connectors: ${workspace.connectorsCount} registered connector(s) ready for safe inspection.`
    );
  }

  if (learnedCandidate) {
    parts.push(
      `Insight Captured: "${learnedCandidate.insightText.slice(0, 90)}${learnedCandidate.insightText.length > 90 ? '...' : ''}" has been saved to CTRL Mind's adaptive queue.`
    );
  }

  const targetSection =
    primary.actionType === 'navigate'
      ? (primary.actionTarget as NavSection | undefined) || DOMAIN_TO_SECTION[primary.domain]
      : undefined;

  const suggestedAction =
    primary.actionType !== 'none'
      ? {
          label:
            primary.actionType === 'run-audit'
              ? 'Open Threat & Crypto Lab'
              : `Open ${primary.domain}`,
          actionType: primary.actionType,
          actionTarget: targetSection || primary.actionTarget,
        }
      : undefined;

  const matchedClusters = Array.from(
    tokenizeAndExpand(`${primary.conceptTitle} ${primary.conceptTags.join(' ')}`).clusters
  );

  return {
    replyText: parts.join('\n\n'),
    thinkingSteps,
    matchedConcepts:
      matchedClusters.length > 0 ? matchedClusters : [primary.domain],
    primaryDomain: primary.domain,
    suggestedAction,
    learnedCandidate,
  };
}

export interface CtrlVisionPillarStatus {
  id: string;
  title: string;
  score: number;
  summary: string;
  prompt: string;
}

export function evaluateCtrlVisionPillars(
  workspace: MindWorkspaceContext
): CtrlVisionPillarStatus[] {
  const securityPillarScore = Math.min(100, workspace.analytics.securityScore);
  const accountsScore =
    workspace.accountsCount > 0
      ? Math.round((workspace.analytics.twoFactorCoveragePct * 0.7) + 30)
      : 40;
  const projectsScore =
    workspace.projectsCount > 0
      ? Math.max(45, workspace.analytics.milestoneCompletionPct)
      : 35;
  const devicesScore =
    workspace.devicesCount > 0
      ? Math.min(100, 65 + workspace.devicesCount * 10)
      : 35;
  const automationScore =
    workspace.workflowsCount + workspace.connectorsCount > 0
      ? Math.min(
          100,
          55 + (workspace.workflowsCount + workspace.connectorsCount) * 12
        )
      : 35;

  return [
    {
      id: 'security-vault',
      title: 'Security & Vault',
      score: securityPillarScore,
      summary: `${workspace.encryptedVaultCount}/${workspace.vaultCount} encrypted · Score ${workspace.analytics.securityScore}/100`,
      prompt: 'Why does Vault use AES-256-GCM encryption and how do I set an App Security PIN?',
    },
    {
      id: 'accounts-2fa',
      title: 'Accounts & 2FA',
      score: accountsScore,
      summary: `${workspace.accountsCount} accounts · ${workspace.analytics.twoFactorCoveragePct}% 2FA`,
      prompt: 'Apne accounts, passwords aur 2FA codes CTRL me safe kaha aur kaise save rakhe?',
    },
    {
      id: 'projects-exec',
      title: 'Projects & Execution',
      score: projectsScore,
      summary: `${workspace.projectsCount} projects · ${workspace.analytics.milestoneCompletionPct}% milestones`,
      prompt: 'How do Projects, milestones, and Today tasks connect inside CTRL?',
    },
    {
      id: 'systems-devices',
      title: 'Systems & Consented Devices',
      score: devicesScore,
      summary: `${workspace.devicesCount} device(s) · Desktop/Mobile Mode`,
      prompt: 'Laptop aur mobile ko confirmation popup aur 6-digit PIN ke sath kaise connect kare?',
    },
    {
      id: 'automation-apis',
      title: 'Automation, IoT & APIs',
      score: automationScore,
      summary: `${workspace.workflowsCount} workflows · ${workspace.connectorsCount} APIs`,
      prompt: 'How do Automation Webhooks, MQTT IoT telemetry, and API connectors work together?',
    },
  ];
}


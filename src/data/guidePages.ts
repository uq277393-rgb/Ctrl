export interface GuidePageSection {
  heading: string;
  paragraphs?: string[];
  bullets?: { label: string; text: string }[];
}

export type GuidePageId =
  | 'remote-device-control'
  | 'save-accounts-safely'
  | 'iot-control'
  | 'automation-webhooks'
  | 'web-ssh-server-monitoring'
  | 'projects-ctrl-mind';

export interface GuidePageData {
  id: GuidePageId;
  path: string;
  navLabel: string;
  shortDesc: string;
  title: string;
  description: string;
  heading: string;
  badge: string;
  intro: string;
  accent: 'cyan' | 'violet' | 'emerald' | 'amber';
  sections: GuidePageSection[];
}

export const GUIDE_PAGES: Record<GuidePageId, GuidePageData> = {
  'remote-device-control': {
    id: 'remote-device-control',
    path: '/remote-device-control',
    navLabel: 'Device & Companion Control',
    shortDesc: 'Manage your laptop & mobile or assist consented devices with PIN verification.',
    title: 'Remote Device Control From One Dashboard - CTRL',
    description:
      'Need to control your laptop from your phone or assist a team device safely? Pair devices inside CTRL with popup approval, 6-digit PIN, and instant lock.',
    heading: 'Remote Device Control From One Dashboard',
    badge: 'DESKTOP MODE · MOBILE MODE · PIN CONSENT',
    accent: 'emerald',
    intro:
      'Managing multiple personal devices or helping a colleague troubleshoot a workstation should not require messy link sharing or risky background software. CTRL brings device control and companion management into one browser dashboard with automatic Desktop Mode and Mobile Mode, explicit confirmation popups, and a time-limited 6-digit verification PIN.',
    sections: [
      {
        heading: 'Control Your Own Laptop & Mobile—or Consented Devices Safely',
        bullets: [
          {
            label: 'Automatic Desktop Mode & Mobile Mode',
            text: 'Open CTRL on a laptop or desktop for full multi-panel administration, or open the same account on your smartphone for clean touch-friendly Mobile Mode without losing any controls.',
          },
          {
            label: 'Direct Request Without Link Sharing',
            text: 'From your signed-in admin dashboard, select a registered device and send a pairing request directly inside CTRL—no external invite link or third-party executable installer is needed.',
          },
          {
            label: 'Mandatory Confirmation Popup & 6-Digit PIN',
            text: 'Whether you are linking your own laptop to your phone or assisting an authorized teammate, the target device shows a clear confirmation popup that must be accepted manually alongside a 6-digit PIN before any session becomes active.',
          },
          {
            label: 'Instant Lock & Disconnect Anytime',
            text: 'Both the controller dashboard and the connected device keep visible Lock and Disconnect buttons on screen so either side can end the session in one click.',
          },
        ],
      },
      {
        heading: 'Strictly Owner-Authorized and Transparent',
        paragraphs: [
          'CTRL is built exclusively for your own devices and systems where the device owner grants explicit approval. Every action belongs to your authenticated account under Firebase security rules, protected by your App Security PIN and client-side vault encryption.',
        ],
      },
    ],
  },
  'save-accounts-safely': {
    id: 'save-accounts-safely',
    path: '/save-accounts-safely',
    navLabel: 'Save Accounts Safely',
    shortDesc: 'Encrypted AES-256-GCM vault for accounts, Gmail logins, passwords, and 2FA codes.',
    title: 'Where to Save Accounts, Passwords & 2FA Safely - CTRL',
    description:
      'Wondering where to save accounts, Gmail logins, passwords, and 2FA codes safely? Store them inside CTRL with AES-256-GCM encryption and App PIN lock.',
    heading: 'Where to Save Accounts, Passwords & 2FA Safely',
    badge: 'AES-256-GCM ENCRYPTED VAULT & ACCOUNT HUB',
    accent: 'amber',
    intro:
      'Many people wonder where to save their online accounts, emails, passwords, and recovery keys safely without relying on plain text notes or insecure spreadsheets. CTRL combines multi-account login management with a client-side AES-256-GCM Security Vault and built-in TOTP authenticator so your credentials stay encrypted inside your browser.',
    sections: [
      {
        heading: 'How CTRL Protects Your Saved Accounts & Credentials',
        bullets: [
          {
            label: 'Browser-Local AES-256-GCM Encryption',
            text: 'Every password, API key, recovery phrase, or private account note stored in CTRL Security Hub is encrypted inside your browser using WebCrypto AES-256-GCM before optional sync.',
          },
          {
            label: 'Built-In 2FA TOTP Authenticator',
            text: 'Keep time-based one-time verification codes (TOTP) alongside your saved account entries so you can manage two-factor logins cleanly from desktop or mobile.',
          },
          {
            label: 'Multi-Account Switcher on One Device',
            text: 'Save multiple CTRL profiles on the same device with isolated local workspaces—switch between work, personal, and project accounts in seconds without leaking passwords in browser storage.',
          },
          {
            label: 'App Security PIN & Editable Account Info',
            text: 'Protect your entire dashboard with an App Security PIN lock screen on entry, and update your display name, photo, email, or password anytime from the Account Info menu.',
          },
        ],
      },
      {
        heading: 'Full Backup Ownership',
        paragraphs: [
          'Unlike closed password silos, CTRL lets you export a structured JSON backup of your workspace anytime from Monitoring & Data. Your accounts remain isolated per user ID and accessible across both desktop and mobile browsers.',
        ],
      },
    ],
  },
  'iot-control': {
    id: 'iot-control',
    path: '/iot-control',
    navLabel: 'IoT Control',
    shortDesc: 'Monitor MQTT sensors and send authorized IoT device commands online.',
    title: 'Control IoT Devices Online - CTRL',
    description:
      'Want to monitor sensors and control IoT devices online without messy tools? Connect MQTT brokers in CTRL for live telemetry and one-click commands.',
    heading: 'Control IoT Devices Online With CTRL',
    badge: 'MQTT TELEMETRY & CONNECTED SENSORS',
    accent: 'cyan',
    intro:
      'CTRL lets developers, makers, and technical operators monitor and control IoT devices online from a single browser-based workspace. Instead of switching between separate mobile apps, serial monitors, and command-line tools, you can connect your MQTT brokers and authorized endpoints directly inside the CTRL dashboard and manage them securely across desktop and mobile mode.',
    sections: [
      {
        heading: 'How IoT Control Works in CTRL',
        bullets: [
          {
            label: 'Configure Your Broker Endpoint',
            text: 'Open the Integrations and IoT section inside your CTRL workspace to register an authorized MQTT broker over secure WebSockets or HTTPS API endpoints that you own.',
          },
          {
            label: 'Subscribe to Live Telemetry Topics',
            text: 'Add sensor topics such as temperature, humidity, voltage, relay state, or device heartbeat channels. Incoming JSON payloads appear cleanly inside your dashboard in real time so you can inspect status changes instantly.',
          },
          {
            label: 'Send Authorized Control Commands',
            text: 'Publish validated messages back to target device topics to toggle switches, adjust thresholds, trigger status refreshes, or run scheduled maintenance checks without installing extra desktop executables.',
          },
          {
            label: 'Monitor Health and Alerts',
            text: 'Combine IoT telemetry checks with scheduled HTTPS probes and activity logs so offline sensors or unexpected readings are easy to spot and review.',
          },
        ],
      },
      {
        heading: 'Security and Owner Verification',
        paragraphs: [
          'Every broker configuration and telemetry stream belongs strictly to your authenticated owner account in CTRL. Sensitive credentials stay protected inside the browser-local AES-256-GCM encrypted vault, and access remains isolated behind Firebase Authentication and your optional App Security PIN. You can disconnect an endpoint, pause telemetry subscriptions, or export a JSON backup of your workspace configuration at any time.',
        ],
      },
      {
        heading: 'Built for Desktop and Mobile Mode',
        paragraphs: [
          'Because CTRL runs as a responsive Progressive Web App, the same IoT control console works smoothly on a laptop screen in your lab and on your phone while you are away from your desk. Open the workspace anytime to review live states and keep connected hardware running reliably.',
        ],
      },
    ],
  },
  'automation-webhooks': {
    id: 'automation-webhooks',
    path: '/automation-webhooks',
    navLabel: 'Automation Webhooks',
    shortDesc: 'Schedule HTTPS webhooks, API payloads, and event-driven automations.',
    title: 'Automation Webhooks Setup - CTRL',
    description:
      'Tired of repeating manual tasks or running cron servers? Automate HTTPS webhooks, custom JSON payloads, and scheduled jobs directly inside CTRL.',
    heading: 'Automation Webhooks Setup in CTRL',
    badge: 'EVENT-DRIVEN HTTPS WORKFLOWS',
    accent: 'violet',
    intro:
      'Automation webhooks turn repetitive manual tasks into reliable, event-driven workflows. Inside CTRL, you can configure, test, schedule, and inspect authenticated HTTPS webhooks directly from your browser without setting up a separate automation server or maintaining scattered cron scripts for every service integration.',
    sections: [
      {
        heading: 'How to Set Up Automation Webhooks in CTRL',
        bullets: [
          {
            label: 'Create a Webhook Rule',
            text: 'Navigate to the Automation and Webhooks panel inside your CTRL workspace and add a new workflow with a clear name, target HTTPS endpoint URL, and HTTP method such as POST, PUT, or GET.',
          },
          {
            label: 'Attach Headers and JSON Payload',
            text: 'Add custom request headers, bearer tokens, or secret signatures alongside a structured JSON body. CTRL validates payloads cleanly before dispatching requests so connected services receive consistent data every time.',
          },
          {
            label: 'Choose Manual, Scheduled, or Event Triggers',
            text: 'Trigger a webhook instantly with one click for testing, assign a recurring schedule for routine jobs such as daily backups and health checks, or pair it with project tasks and IoT telemetry updates.',
          },
          {
            label: 'Review Execution Logs and Responses',
            text: 'Every webhook run records timestamps, HTTP status codes, and response summaries inside your monitoring view, making it simple to debug failed requests or confirm successful delivery.',
          },
        ],
      },
      {
        heading: 'Safe Defaults and Account Isolation',
        paragraphs: [
          'CTRL enforces owner-only access on every configured webhook. API keys and secret notes stay protected with client-side AES-256-GCM encryption inside your browser vault, and each account keeps its own isolated workspace state. Whenever you want to move or archive your automation rules, you can export a complete JSON backup directly from the dashboard.',
        ],
      },
      {
        heading: 'Works Across Every Device',
        paragraphs: [
          'Manage your automation workflows from a desktop workstation or pause, inspect, and trigger jobs quickly from your mobile browser using the exact same unified CTRL interface. With clear execution logs and instant editing, keeping integrations healthy stays effortless day after day.',
        ],
      },
    ],
  },
  'web-ssh-server-monitoring': {
    id: 'web-ssh-server-monitoring',
    path: '/web-ssh-server-monitoring',
    navLabel: 'Web-SSH & Monitoring',
    shortDesc: 'Administer Linux servers via Web-SSH and track live uptime & API logs.',
    title: 'Web-SSH Server Control & Live Monitoring - CTRL',
    description:
      'Managing Linux servers and APIs across too many tabs? Open browser Web-SSH, run HTTPS uptime checks, and inspect live system logs inside CTRL.',
    heading: 'Web-SSH Server Control & Live Monitoring',
    badge: 'SYSTEMS CONSOLE & REAL-TIME OBSERVABILITY',
    accent: 'cyan',
    intro:
      'Checking production APIs, restarting an authorized Linux service, and inspecting webhook logs should not require five separate terminal windows and monitoring tabs. CTRL puts an interactive Web-SSH operations console alongside live API probes, uptime metrics, and activity logs in a single command center.',
    sections: [
      {
        heading: 'What You Can Do From Web-SSH & Monitoring',
        bullets: [
          {
            label: 'Browser Web-SSH Operations Console',
            text: 'Connect directly to Linux hosts and servers that you own or administer without installing separate desktop SSH clients, keeping command workflows accessible from any authorized browser.',
          },
          {
            label: 'Live HTTPS API Health Probes',
            text: 'Monitor REST endpoints, check HTTP status codes and response latency, and spot service interruptions immediately inside the Monitoring & Systems view.',
          },
          {
            label: 'Unified Activity & Webhook Logs',
            text: 'Track every scheduled webhook execution, IoT telemetry heartbeat, and device companion event with clear timestamps so debugging takes seconds.',
          },
          {
            label: 'Instant JSON Workspace Backups',
            text: 'Export your server configs, automation rules, and monitoring settings as a clean JSON backup archive anytime.',
          },
        ],
      },
      {
        heading: 'Authorized Access Only',
        paragraphs: [
          'All server profiles and monitoring probes stay strictly scoped to your authenticated CTRL account. Access requires Firebase sign-in and optional App Security PIN verification on your device.',
        ],
      },
    ],
  },
  'projects-ctrl-mind': {
    id: 'projects-ctrl-mind',
    path: '/projects-ctrl-mind',
    navLabel: 'Projects & CTRL Mind',
    shortDesc: 'Organize milestones, tasks, Markdown notes, and planning in CTRL Mind.',
    title: 'Project Management & CTRL Mind Workspace - CTRL',
    description:
      'Struggling to connect project plans with daily work? Organize milestones, tasks, Markdown notes, and CTRL Mind planning inside one workspace.',
    heading: 'Project Management & CTRL Mind Workspace',
    badge: 'UNIFIED PLANNING & EXECUTION',
    accent: 'violet',
    intro:
      'Great engineering work connects planning directly to execution. Inside CTRL, your Projects board and CTRL Mind workspace sit right beside your automations, servers, and device tools—so ideas, milestones, daily tasks, and technical notes turn smoothly into finished work.',
    sections: [
      {
        heading: 'How Projects & CTRL Mind Work Together',
        bullets: [
          {
            label: 'Structured Projects & Milestones',
            text: 'Break builds into clear phases, assign task priorities, track completion progress, and keep deliverables organized without bloated enterprise project software.',
          },
          {
            label: 'CTRL Mind Planning Layer',
            text: 'Capture operational thoughts, architecture plans, and workflow checklists inside CTRL Mind so context stays linked to the actual systems and automations you run.',
          },
          {
            label: 'Fast Markdown Workspace Notes',
            text: 'Write formatted commands, runbooks, and launch checklists cleanly, ready whenever you switch between Desktop Mode and Mobile Mode.',
          },
          {
            label: 'Isolated Per-Account Workspace',
            text: 'Every project, note, and plan stays private to your signed-in account with quick switching across multiple workspaces saved on your device.',
          },
        ],
      },
      {
        heading: 'Designed for Speed and Clarity',
        paragraphs: [
          'Whether you are a solo builder tracking a launch or a technical operator coordinating infrastructure tasks, CTRL keeps projects, thinking, and tools inside one calm dark command center.',
        ],
      },
    ],
  },
};

export const GUIDE_PAGE_LIST: GuidePageData[] = [
  GUIDE_PAGES['remote-device-control'],
  GUIDE_PAGES['save-accounts-safely'],
  GUIDE_PAGES['iot-control'],
  GUIDE_PAGES['automation-webhooks'],
  GUIDE_PAGES['web-ssh-server-monitoring'],
  GUIDE_PAGES['projects-ctrl-mind'],
];

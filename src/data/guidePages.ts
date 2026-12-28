export interface GuidePageSection {
  heading: string;
  paragraphs?: string[];
  bullets?: { label: string; text: string }[];
}

export interface GuidePageData {
  id: 'iot-control' | 'automation-webhooks' | 'remote-device-control';
  path: string;
  navLabel: string;
  title: string;
  description: string;
  heading: string;
  badge: string;
  intro: string;
  accent: 'cyan' | 'violet' | 'emerald';
  sections: GuidePageSection[];
}

export const GUIDE_PAGES: Record<GuidePageData['id'], GuidePageData> = {
  'iot-control': {
    id: 'iot-control',
    path: '/iot-control',
    navLabel: 'IoT Control',
    title: 'Control IoT Devices Online - CTRL',
    description:
      'Control IoT devices online with CTRL using live MQTT telemetry, broker status checks, and owner-authorized controls from one secure dashboard.',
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
    title: 'Automation Webhooks Setup - CTRL',
    description:
      'Set up automation webhooks in CTRL to trigger authenticated HTTPS workflows, schedule recurring tasks, and log responses in one web workspace.',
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
  'remote-device-control': {
    id: 'remote-device-control',
    path: '/remote-device-control',
    navLabel: 'Remote Device Control',
    title: 'Remote Device Control From One Dashboard - CTRL',
    description:
      'Manage your own laptop and mobile devices from one CTRL dashboard using owner-initiated pairing, confirmation popups, PIN lock, and instant disconnect.',
    heading: 'Remote Device Control From One Dashboard',
    badge: 'OWNER-CONSENTED DESKTOP & MOBILE MODE',
    accent: 'emerald',
    intro:
      'Managing your own laptop and phone separately slows down daily engineering work. CTRL brings remote device control into one dashboard so you can link your personal desktop and mobile browser sessions safely, switch between desktop mode and mobile mode automatically, and manage authorized systems without sharing risky public links.',
    sections: [
      {
        heading: 'How Remote Device Control Works in CTRL',
        bullets: [
          {
            label: 'Automatic Desktop and Mobile Mode',
            text: 'When you open CTRL on a computer, it adapts to desktop mode for full console workflows and wide telemetry views. On a phone, it shifts smoothly to mobile mode for fast, touch-friendly monitoring and controls.',
          },
          {
            label: 'Owner-Initiated Connection Request',
            text: 'From your signed-in admin account, select your own registered device and send a pairing request directly inside CTRL. No public link sharing or third-party remote installer is required.',
          },
          {
            label: 'Explicit Confirmation Popup and 6-Digit PIN',
            text: 'On the target device, CTRL displays a clear confirmation popup that must be accepted manually before pairing activates. Connections are additionally protected by a time-limited 6-digit verification PIN and your personal App Security PIN.',
          },
          {
            label: 'Live Control and Instant Disconnect',
            text: 'Once verified, you can inspect device status, review logs, open authorized Web-SSH sessions, or trigger approved workspace actions from one dashboard. Both desktop and mobile views include immediate lock and disconnect controls to end access at any instant.',
          },
        ],
      },
      {
        heading: 'Built Around Consent and Privacy',
        paragraphs: [
          'CTRL is designed strictly for devices and servers you own or have explicit written permission to manage. Every session belongs solely to the authenticated owner account, isolated by Firebase Authentication rules and browser-local encryption, with zero third-party ad tracking or hidden background agents.',
        ],
      },
      {
        heading: 'Ready Anywhere You Work',
        paragraphs: [
          'Whether you are checking a paired workstation from your phone on the go or switching back to your desk, CTRL keeps your device status, security controls, and workspace tools synced together inside one clean dashboard.',
        ],
      },
    ],
  },
};

export const GUIDE_PAGE_LIST: GuidePageData[] = [
  GUIDE_PAGES['iot-control'],
  GUIDE_PAGES['automation-webhooks'],
  GUIDE_PAGES['remote-device-control'],
];

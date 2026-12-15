import React, { useState, useMemo } from 'react';
import {
  Search,
  BookOpen,
  Smartphone,
  Terminal,
  Brain,
  FolderKanban,
  Mail,
  Workflow,
  Shield,
  Activity,
  Crown,
  Users,
  ShieldCheck,
  Server,
  ArrowRight,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { NavSection } from '../types';

interface HelpCenterPageProps {
  isAdmin: boolean;
  onNavigate: (section: NavSection) => void;
}

type HelpCategory =
  | 'All'
  | 'Getting Started'
  | 'Mobile Robot'
  | 'Pro Tools'
  | 'Security & Admin'
  | 'Hosting & Fixes';

interface HelpGuideItem {
  id: string;
  title: string;
  category: Exclude<HelpCategory, 'All'>;
  tierLabel: 'Free (All Users)' | 'Pro / Company' | 'Admin Only';
  targetSection?: NavSection;
  keywords: string[];
  summary: string;
  whatItDoes: string;
  steps: string[];
  icon: React.ReactNode;
}

const HELP_CATEGORIES: HelpCategory[] = [
  'All',
  'Getting Started',
  'Mobile Robot',
  'Pro Tools',
  'Security & Admin',
  'Hosting & Fixes',
];

export const HelpCenterPage: React.FC<HelpCenterPageProps> = ({
  isAdmin,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HelpCategory>('All');
  const [expandedId, setExpandedId] = useState<string>('mobile-robot');

  const guides: HelpGuideItem[] = useMemo(
    () => [
      {
        id: 'command-center',
        title: 'Command Center & Live Telemetry Graphs',
        category: 'Getting Started',
        tierLabel: 'Free (All Users)',
        targetSection: 'dashboard',
        keywords: [
          'dashboard',
          'home',
          'tasks',
          'notes',
          'charts',
          'graphs',
          'telemetry',
          'start',
          'urdu',
          'guide',
        ],
        summary:
          'Your main CTRL home screen showing live visual SVG telemetry charts, daily tasks, quick notes, AI coordinator, and module shortcuts.',
        whatItDoes:
          'Displays task completion progress, system pillar activity graphs, device readiness metrics, alerts, and lets you type natural commands like "project Website" or "task Check server".',
        steps: [
          'Check the Live Visual Telemetry panel at the top to see real-time completion rates, active devices, and security health graphs.',
          'Add daily items under Today\'s Tasks or save commands/ideas in Quick Notes.',
          'Type any command or question into the CTRL Instruction Coordinator bar and click Run / Ask CTRL AI.',
          'Use the Download App banner anytime to install CTRL as a standalone PWA app with animated splash launch.',
        ],
        icon: <BookOpen className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />,
      },
      {
        id: 'mobile-robot',
        title: 'My Mobile Robot & Remote App Launcher',
        category: 'Mobile Robot',
        tierLabel: 'Free (All Users)',
        targetSection: 'systems',
        keywords: [
          'mobile',
          'phone',
          'robot',
          'android',
          'iphone',
          'apps',
          'whatsapp',
          'youtube',
          'pin',
          'pair',
          'siren',
          'gps',
          'location',
          'lock',
          'termux',
          'desktop agent',
        ],
        summary:
          'Pair your phone with a 6-digit 2FA PIN so you can launch synced phone apps, ring Find-My-Phone siren, ping GPS, push clipboard, or lock controls safely from this website.',
        whatItDoes:
          'Connects a private WebSocket robot channel between your mobile phone (or Desktop/Server background agent) and your signed-in CTRL account. No other user can access your device.',
        steps: [
          'Open Mobile & Systems -> My Mobile Robot and click "Generate Pairing Link & PIN".',
          'Open the generated private pairing link on your mobile phone and enter the 6-digit PIN shown on screen.',
          'On the phone robot screen, manage your Synced Mobile Apps (preset apps + custom app URIs or Termux `pm list packages` bridge on Android).',
          'From the website dashboard, click any synced app to launch it on your phone, send alerts/clipboard text, trigger Vibrate/Siren/Flash, or tap Control Lock to freeze remote execution anytime.',
        ],
        icon: <Smartphone className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />,
      },
      {
        id: 'desktop-agent',
        title: '24/7 Background Desktop / Server Agent',
        category: 'Mobile Robot',
        tierLabel: 'Free (All Users)',
        targetSection: 'systems',
        keywords: [
          'agent',
          'background',
          'windows',
          'mac',
          'linux',
          'node',
          'daemon',
          'always on',
          'robot',
          'pc',
        ],
        summary:
          'Keep laptops, office PCs, or headless Linux servers paired online 24/7 without keeping a browser tab open.',
        whatItDoes:
          'Runs a lightweight zero-dependency Node.js heartbeat & command listener script (`ctrl-desktop-agent.mjs`) that registers device telemetry and executes authorized commands.',
        steps: [
          'Generate a Pairing Link & PIN inside Mobile & Systems -> My Mobile Robot.',
          'Copy the "Desktop / Server Background Agent" script from the pairing/device panel.',
          'Save it as `ctrl-desktop-agent.mjs` on your computer and run `node ctrl-desktop-agent.mjs` with your pairing token & PIN.',
          'Your workstation stays online in your CTRL dashboard for team or personal monitoring.',
        ],
        icon: <Server className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />,
      },
      {
        id: 'ssh-iot-gateway',
        title: 'Web-SSH Terminal & MQTT IoT Bridge',
        category: 'Pro Tools',
        tierLabel: 'Pro / Company',
        targetSection: 'systems',
        keywords: [
          'ssh',
          'linux',
          'server',
          'terminal',
          'mqtt',
          'iot',
          'hardware',
          'sensors',
          'esp32',
          'raspberry pi',
          'api',
        ],
        summary:
          'Open interactive Web-SSH remote Linux server terminals and publish/subscribe to MQTT IoT topics directly through CTRL.',
        whatItDoes:
          'Connects via secure WebSocket to CTRL\'s backend SSH2 client and MQTT broker client, blocking private SSRF targets while enabling real server administration and IoT telemetry.',
        steps: [
          'Go to Mobile & Systems -> SSH & IoT Gateway (requires Personal Pro, Company Enterprise, or Admin).',
          'Enter your server host, port, username, and password or private key to launch an interactive SSH shell.',
          'Switch to the MQTT IoT tab to connect to an MQTT broker URL, subscribe to sensor topics, and publish control payloads.',
          'Use the Developer & APIs tab to probe HTTPS REST endpoints with server-side latency measurement.',
        ],
        icon: <Terminal className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />,
      },
      {
        id: 'company-team-rbac',
        title: 'Company Team Workspace & Role Control (RBAC)',
        category: 'Pro Tools',
        tierLabel: 'Pro / Company',
        targetSection: 'systems',
        keywords: [
          'company',
          'team',
          'organization',
          'rbac',
          'role',
          'admin',
          'operator',
          'viewer',
          'enterprise',
          'multi user',
        ],
        summary:
          'Manage an organization team with structured roles: Admin (full governance), Operator (run devices & flows), and Viewer (read-only audit access).',
        whatItDoes:
          'Lets companies register their Organization Name, invite team operators by email or handle, assign or change RBAC roles anytime, and remove access in one click.',
        steps: [
          'Open Mobile & Systems -> Company Team (RBAC) tab.',
          'Set your Organization Name (e.g. Acme Tech Ops) and save.',
          'Add team members using their Google email or operator handle and choose Admin, Operator, or Viewer.',
          'Update member roles or revoke access anytime directly from the team table.',
        ],
        icon: <Users className="h-5 w-5 text-emerald-400" aria-hidden="true" />,
      },
      {
        id: 'ctrl-mind',
        title: 'CTRL Mind AI & Trainable Concept Engine',
        category: 'Pro Tools',
        tierLabel: 'Pro / Company',
        targetSection: 'mind',
        keywords: [
          'ai',
          'mind',
          'brain',
          'assistant',
          'ollama',
          'skills',
          'chat',
          'learn',
        ],
        summary:
          'Built-in offline-capable conceptual AI engine that reasons across your workspace, learns verified insights, and connects optionally to your local Ollama runtime.',
        whatItDoes:
          'Answers architectural, security, automation, and navigation questions using built-in + Admin-trained skill packs without requiring any paid external LLM API keys.',
        steps: [
          'Open CTRL Mind from the left sidebar (or ask directly in Command Center).',
          'Ask any question about projects, cybersecurity, SSH/MQTT, or workspace automation.',
          'Click suggested workspace action buttons inside replies to jump to tools or auto-create tasks/projects.',
          'Use the Multi-AI Switcher if you want formatted prompts for external tools or your local Ollama instance.',
        ],
        icon: <Brain className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />,
      },
      {
        id: 'projects-comms',
        title: 'Projects, 2FA Accounts Vault & CTRL Mail',
        category: 'Pro Tools',
        tierLabel: 'Pro / Company',
        targetSection: 'projects',
        keywords: [
          'projects',
          'milestones',
          'accounts',
          'email',
          'ctrl mail',
          '2fa',
          'totp',
          'authenticator',
        ],
        summary:
          'Track multi-milestone software/ops projects, generate live 6-digit TOTP 2FA authenticator codes, and send instant WebSocket messages with CTRL Mail.',
        whatItDoes:
          'Combines delivery tracking (Projects) with real-time RFC-6238 TOTP code generation and authenticated `@ctrl.local` internal messaging (Accounts & Email).',
        steps: [
          'Open Projects to create projects, set deadlines, track Planning -> Active -> Review -> Completed states, and check off milestones.',
          'Open Accounts & Email to save service logins with live 30-second 2FA TOTP countdown codes.',
          'Switch to CTRL Mail inside Accounts & Email to message other signed-in CTRL operators in real time.',
        ],
        icon: <FolderKanban className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />,
      },
      {
        id: 'automation-webhooks',
        title: '24/7 Background Scheduler & Inbound Webhooks',
        category: 'Pro Tools',
        tierLabel: 'Pro / Company',
        targetSection: 'automation',
        keywords: [
          'automation',
          'workflow',
          'webhook',
          'scheduler',
          'cron',
          '24/7',
          'github',
          'stripe',
          'trigger',
        ],
        summary:
          'Build multi-step workflows, schedule tasks/HTTP checks that keep running 24/7 on the server even when you close the browser, and receive signed webhooks.',
        whatItDoes:
          'Executes client workflows and server-side interval jobs, plus creates secret-protected `/api/hooks/:id` URLs for external services like GitHub or CI pipelines.',
        steps: [
          'Open Automation to create client workflows or switch to 24/7 Server Schedules.',
          'Set an interval (e.g. every 15 minutes) to probe URLs or push scheduled alerts/tasks automatically.',
          'Under Inbound Webhooks, generate a secret-signed endpoint URL and paste it into any external system.',
        ],
        icon: <Workflow className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />,
      },
      {
        id: 'security-monitoring',
        title: 'AES-256 Security Vault, Cyber Academy & Monitoring',
        category: 'Security & Admin',
        tierLabel: 'Pro / Company',
        targetSection: 'security',
        keywords: [
          'security',
          'vault',
          'aes',
          'encrypt',
          'password',
          'cyber',
          'course',
          'monitoring',
          'backup',
          'export',
          'import',
        ],
        summary:
          'Encrypt sensitive passwords client-side with AES-256-GCM, complete interactive cybersecurity labs, and inspect audit trails & JSON workspace backups.',
        whatItDoes:
          'Protects vault entries using WebCrypto PBKDF2 + AES-GCM before storage, teaches defensive labs in Cyber Academy, and offers full workspace JSON export/restore in Monitoring.',
        steps: [
          'Open Security, set an AES-256 vault passphrase when saving secrets so plaintext never leaves your browser unencrypted.',
          'Open interactive Cybersecurity courses to run lab commands and track completion.',
          'Open Monitoring to run device fleet health sweeps, review pillar audit logs, or export/import workspace JSON backups.',
        ],
        icon: <Shield className="h-5 w-5 text-emerald-400" aria-hidden="true" />,
      },
      {
        id: 'membership-admin',
        title: 'Membership Plans (PKR) & Admin Control Center',
        category: 'Security & Admin',
        tierLabel: isAdmin ? 'Admin Only' : 'Free (All Users)',
        targetSection: isAdmin ? 'admin-panel' : 'membership',
        keywords: [
          'membership',
          'pro',
          'company',
          'enterprise',
          'pkr',
          '1299',
          '25000',
          '5000',
          '50000',
          'admin',
          'on',
          'off',
          'upgrade',
          'code',
        ],
        summary:
          'Choose Personal Pro (PKR 1,299/mo · 25,000/yr) or Company Enterprise (PKR 5,000/mo · 50,000/yr), redeem activation codes, or manage the entire platform from Admin Panel.',
        whatItDoes:
          'Controls feature gates cleanly: Local Free users keep Mobile Robot + Dashboard free, while Verified Admin can toggle any user\'s membership ON/OFF instantly, approve plan requests, broadcast notices, or enable maintenance mode.',
        steps: [
          'Visit Membership to compare Personal Pro and Company Enterprise plans or redeem a CTRL activation code.',
          'Submit an activation request with your organization or payment reference if paying via Admin.',
          'Verified Admin opens Admin Panel -> Memberships & Site Governance to turn any user\'s Pro/Company access ON or OFF with 1 click.',
        ],
        icon: isAdmin ? (
          <ShieldCheck className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
        ) : (
          <Crown className="h-5 w-5 text-amber-300" aria-hidden="true" />
        ),
      },
      {
        id: 'hosting-troubleshooting',
        title: 'Hosting Fix: Why Graphs, Styles or Charts Look Like Plain Text',
        category: 'Hosting & Fixes',
        tierLabel: 'Free (All Users)',
        keywords: [
          'host',
          'hosting',
          'deploy',
          'graph',
          'graphs',
          'css',
          'text',
          'plain text',
          'blank',
          'build',
          'dist',
          'tailwind',
          'images',
          'social card',
          'og',
        ],
        summary:
          'Why uploaded sites sometimes show plain text without CSS, charts, or social preview cards — and the exact 2 commands that fix it permanently.',
        whatItDoes:
          'Explains the difference between raw source `index.html` (which references uncompiled `/src/main.tsx` and Tailwind v4) vs. the compiled production bundle in `dist/` served by `server.ts`.',
        steps: [
          'Never upload raw root `index.html` directly to a static host without building first — browsers cannot execute `.tsx` or `@import "tailwindcss"` directly, which causes plain `<noscript>` text or unstyled output.',
          'On any Node.js host (Render, Railway, VPS, Fly.io), set Build Command: `npm install && npm run build` and Start Command: `npm start`.',
          'If using a static-only host (Netlify/Vercel static), set Build Command: `npm run build` and Publish Directory: `dist` (note: backend WebSockets, SSH, and pairing APIs require Node hosting with `npm start`).',
          'For Google Sign-In on a custom domain, add your live domain inside Firebase Console -> Authentication -> Settings -> Authorized domains.',
        ],
        icon: <AlertTriangle className="h-5 w-5 text-amber-300" aria-hidden="true" />,
      },
    ],
    [isAdmin]
  );

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guides.filter((g) => {
      const catMatch =
        selectedCategory === 'All' || g.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.whatItDoes.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.keywords.some((kw) => kw.includes(q)) ||
        g.steps.some((st) => st.toLowerCase().includes(q))
      );
    });
  }, [guides, searchQuery, selectedCategory]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/20 border border-[#00E5FF]/35">
              <BookOpen className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                CTRL Help Center &amp; Tool Guide
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Search any tool or question to learn what it does, how to use it
                step-by-step, and how to deploy CTRL properly.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('systems')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Open Mobile Robot</span>
          </button>
        </div>

        {/* Dedicated Help Center Search Bar */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#00E5FF]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tools & guides (e.g. mobile robot, hosting, ssh, team, webhook, 2fa, membership)..."
            aria-label="Search CTRL Help Center"
            className="w-full rounded-xl bg-[#07101F] border border-white/15 py-3 pl-10 pr-10 text-sm text-white placeholder-slate-400 outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear help search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {HELP_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]'
                    : 'bg-[#07101F] border border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
          <span className="ml-auto text-xs font-mono text-slate-400 tabular-nums">
            {filteredGuides.length} {filteredGuides.length === 1 ? 'guide' : 'guides'}
          </span>
        </div>
      </section>

      {/* Results List */}
      {filteredGuides.length === 0 ? (
        <div className="ctrl-glass rounded-2xl p-8 text-center space-y-3 border border-white/10">
          <Activity className="h-8 w-8 text-slate-500 mx-auto" aria-hidden="true" />
          <p className="text-sm font-medium text-white">
            No Help Center topics matched &ldquo;{searchQuery}&rdquo;.
          </p>
          <p className="text-xs text-slate-400">
            Try keywords like mobile, ssh, iot, hosting, graphs, vault, team, or membership.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-4 py-2 text-xs font-semibold text-[#00E5FF] cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredGuides.map((guide) => {
            const isOpen =
              Boolean(searchQuery.trim()) || expandedId === guide.id;
            return (
              <article
                key={guide.id}
                className="ctrl-glass rounded-2xl p-5 border border-white/10 hover:border-[#00E5FF]/35 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#07101F] border border-white/10">
                        {guide.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          <span className="text-[#00E5FF]">{guide.category}</span>
                          <span className="text-slate-600">·</span>
                          <span
                            className={
                              guide.tierLabel === 'Free (All Users)'
                                ? 'text-emerald-400'
                                : guide.tierLabel === 'Admin Only'
                                  ? 'text-amber-300'
                                  : 'text-[#7B61FF]'
                            }
                          >
                            {guide.tierLabel}
                          </span>
                        </div>
                        <h2 className="text-base font-semibold text-white mt-0.5">
                          {guide.title}
                        </h2>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {guide.summary}
                  </p>

                  {isOpen && (
                    <div className="rounded-xl border border-white/8 bg-[#07101F] p-4 space-y-3">
                      <div>
                        <p className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF]">
                          What This Tool Does
                        </p>
                        <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                          {guide.whatItDoes}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-mono uppercase tracking-wider text-[#7B61FF]">
                          How To Use It (Step-by-Step)
                        </p>
                        <ol className="mt-1.5 space-y-1.5 text-xs text-slate-200">
                          {guide.steps.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2
                                className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5"
                                aria-hidden="true"
                              />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((prev) =>
                        prev === guide.id ? '' : guide.id
                      )
                    }
                    className="text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                  >
                    {isOpen ? 'Hide Steps' : 'Show Step-by-Step Guide'}
                  </button>

                  {guide.targetSection && (
                    <button
                      type="button"
                      onClick={() => onNavigate(guide.targetSection!)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                    >
                      <span>Open Tool</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

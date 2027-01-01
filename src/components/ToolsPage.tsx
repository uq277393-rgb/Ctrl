import React, { useMemo, useState } from 'react';
import {
  Flag,
  Box,
  ShieldAlert,
  Terminal,
  FileSearch,
  Radar,
  KeyRound,
  Crosshair,
  ArrowUpRight,
  Monitor,
  Smartphone,
  LocateFixed,
  Network,
  Laptop,
  Link2,
  Copy,
  Check,
  ShieldCheck,
  Code2,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { REMOTE_CONTROL_TOOLS, TOOLS_LIST } from '../data/connectors';
import type { InAppViewerTarget, ToolItem } from '../types';
import { inspectUrlThreat, sha256Hex } from '../utils/cryptoVault';

const TOOL_ICONS: Record<string, React.ReactNode> = {
  'chrome-rdp': <Monitor className="h-5 w-5" aria-hidden="true" />,
  airdroid: <Smartphone className="h-5 w-5" aria-hidden="true" />,
  'find-device': <LocateFixed className="h-5 w-5" aria-hidden="true" />,
  tailscale: <Network className="h-5 w-5" aria-hidden="true" />,
  rustdesk: <Laptop className="h-5 w-5" aria-hidden="true" />,
  kdeconnect: <Link2 className="h-5 w-5" aria-hidden="true" />,
  tryhackme: <Flag className="h-5 w-5" aria-hidden="true" />,
  hackthebox: <Box className="h-5 w-5" aria-hidden="true" />,
  owasp: <ShieldAlert className="h-5 w-5" aria-hidden="true" />,
  kali: <Terminal className="h-5 w-5" aria-hidden="true" />,
  virustotal: <FileSearch className="h-5 w-5" aria-hidden="true" />,
  shodan: <Radar className="h-5 w-5" aria-hidden="true" />,
  cyberchef: <KeyRound className="h-5 w-5" aria-hidden="true" />,
  mitre: <Crosshair className="h-5 w-5" aria-hidden="true" />,
};

type BuiltinToolMode = 'base64' | 'json' | 'hash' | 'password' | 'url-check';

function generateStrongPassword(length = 20): string {
  const charset =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=';
  const arr = new Uint32Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i += 1) {
      arr[i] = Math.floor(Math.random() * charset.length);
    }
  }
  return Array.from(arr, (n) => charset[n % charset.length]).join('');
}

const ToolGrid: React.FC<{
  tools: ToolItem[];
  columnsClass: string;
  onOpenInApp?: (target: InAppViewerTarget) => void;
}> = ({ tools, columnsClass, onOpenInApp }) => (
  <div className={`grid grid-cols-1 sm:grid-cols-2 ${columnsClass} gap-4`}>
    {tools.map((tool) => (
      <button
        key={tool.id}
        type="button"
        onClick={() =>
          onOpenInApp?.({
            title: tool.name,
            url: tool.url,
            category:
              tool.group === 'remote' ? 'Remote Control' : 'Cybersecurity Tool',
            description: tool.description,
          })
        }
        className="ctrl-glass ctrl-glass-hover group flex flex-col justify-between rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
      >
        <div>
          <div className="flex items-center justify-between gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#07101F] transition-transform duration-200 group-hover:scale-105"
              style={{ color: tool.accentColor }}
            >
              {TOOL_ICONS[tool.id]}
            </div>
            <ArrowUpRight
              className="h-4 w-4 text-slate-500 transition-colors group-hover:text-[#00E5FF]"
              aria-hidden="true"
            />
          </div>

          <h3 className="mt-4 text-base font-semibold text-white group-hover:text-[#00E5FF] transition-colors">
            {tool.name}
          </h3>
          <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
            {tool.description}
          </p>
        </div>

        <p className="mt-4 pt-3 border-t border-white/8 text-xs font-mono text-slate-500 group-hover:text-slate-300 transition-colors w-full">
          Inspect inside CTRL · {tool.domain}
        </p>
      </button>
    ))}
  </div>
);

interface ToolsPageProps {
  onOpenInApp?: (target: InAppViewerTarget) => void;
  onSwitchSystemsTab?: (
    tab: 'mobile-robot' | 'chat-sync' | 'devices' | 'gateway' | 'developer'
  ) => void;
}

export const ToolsPage: React.FC<ToolsPageProps> = ({
  onOpenInApp,
  onSwitchSystemsTab,
}) => {
  const [toolMode, setToolMode] = useState<BuiltinToolMode>('base64');
  const [rawInput, setRawInput] = useState('');
  const [outputText, setOutputText] = useState('');
  const [toolError, setToolError] = useState('');
  const [copiedOut, setCopiedOut] = useState(false);

  const urlInspection = useMemo(() => {
    if (toolMode !== 'url-check' || !rawInput.trim()) return null;
    return inspectUrlThreat(rawInput);
  }, [toolMode, rawInput]);

  const handleEncodeBase64 = () => {
    setToolError('');
    try {
      const bytes = new TextEncoder().encode(rawInput);
      const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
      setOutputText(btoa(bin));
    } catch {
      setToolError('Unable to encode input as Base64.');
    }
  };

  const handleDecodeBase64 = () => {
    setToolError('');
    try {
      const bin = atob(rawInput.trim());
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      setOutputText(new TextDecoder().decode(bytes));
    } catch {
      setToolError('Invalid Base64 text provided.');
    }
  };

  const handleFormatJson = (minify: boolean) => {
    setToolError('');
    try {
      const parsed = JSON.parse(rawInput);
      setOutputText(minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2));
    } catch {
      setToolError('Invalid JSON syntax — check quotes, commas, or brackets.');
    }
  };

  const handleComputeSha256 = async () => {
    setToolError('');
    if (!rawInput) {
      setOutputText('');
      return;
    }
    const digest = await sha256Hex(rawInput);
    setOutputText(digest);
  };

  const handleCopyOutput = async () => {
    if (!outputText) return;
    try {
      await navigator.clipboard.writeText(outputText);
      setCopiedOut(true);
      window.setTimeout(() => setCopiedOut(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          All-In-One CTRL Built-In Tools &amp; Connectors
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Run device control, Web-SSH, MQTT IoT, Base64/JSON/Hash utilities, and
          URL security inspection completely inside CTRL without leaving the web app.
        </p>
      </div>

      {/* 100% Built-In Native CTRL Modules Quick Launch */}
      {onSwitchSystemsTab && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              tab: 'mobile-robot' as const,
              title: 'CTRL Mobile & PC Control',
              desc: 'Pair laptop & phone with 6-digit PIN, ring/vibrate, GPS map, and app commands inside CTRL.',
              icon: <Smartphone className="h-4 w-4 text-[#00E5FF]" />,
            },
            {
              tab: 'gateway' as const,
              title: 'CTRL Web-SSH & MQTT IoT',
              desc: 'Administer Linux servers over SSH and control MQTT sensors live in your browser.',
              icon: <Terminal className="h-4 w-4 text-emerald-400" />,
            },
            {
              tab: 'developer' as const,
              title: 'CTRL API & Webhook Probe',
              desc: 'Test REST endpoints, inspect headers & latency, and log responses inside CTRL.',
              icon: <Code2 className="h-4 w-4 text-[#7B61FF]" />,
            },
            {
              tab: 'chat-sync' as const,
              title: 'CTRL App & Chat Bridge',
              desc: 'Sync and dispatch messages across paired mobile devices from one inbox.',
              icon: <Link2 className="h-4 w-4 text-amber-300" />,
            },
          ].map((mod) => (
            <button
              key={mod.tab}
              type="button"
              onClick={() => onSwitchSystemsTab(mod.tab)}
              className="ctrl-glass ctrl-glass-hover rounded-2xl p-4 text-left space-y-2 border border-white/10 hover:border-[#00E5FF]/40 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#07101F] border border-white/10">
                  {mod.icon}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#00E5FF]">
                  Built-In
                </span>
              </div>
              <h2 className="text-sm font-semibold text-white">{mod.title}</h2>
              <p className="text-xs text-slate-400 leading-relaxed">{mod.desc}</p>
            </button>
          ))}
        </section>
      )}

      {/* Built-In Interactive Browser Workbench (Zero External Sites Needed) */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Built-In Developer &amp; Cyber Workbench (100% Inside CTRL)
              </h2>
              <p className="text-xs text-slate-400">
                Decode payloads, format JSON, generate SHA-256 hashes, create strong passwords, and inspect suspicious URLs locally.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Runs locally in browser</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#07101F] border border-white/10 w-fit">
          {[
            { id: 'base64' as const, label: 'Base64 / URL' },
            { id: 'json' as const, label: 'JSON Formatter' },
            { id: 'hash' as const, label: 'SHA-256 Hash' },
            { id: 'password' as const, label: 'Password Generator' },
            { id: 'url-check' as const, label: 'URL Threat Check' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setToolMode(item.id);
                setToolError('');
                if (item.id === 'password') {
                  setOutputText(generateStrongPassword(20));
                } else {
                  setOutputText('');
                }
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                toolMode === item.id
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {toolMode !== 'password' && (
          <div>
            <label htmlFor="ctrl-builtin-tool-input" className="sr-only">
              Workbench Input
            </label>
            <textarea
              id="ctrl-builtin-tool-input"
              rows={3}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder={
                toolMode === 'url-check'
                  ? 'Paste any URL to check phishing signals, IP literals, or XSS schemes...'
                  : toolMode === 'json'
                    ? 'Paste JSON payload here to validate and format...'
                    : 'Enter text or encoded payload here...'
              }
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-xs sm:text-sm font-mono text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {toolMode === 'base64' && (
            <>
              <button
                type="button"
                onClick={handleEncodeBase64}
                className="rounded-xl bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Encode Base64
              </button>
              <button
                type="button"
                onClick={handleDecodeBase64}
                className="rounded-xl border border-white/15 bg-[#07101F] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
              >
                Decode Base64
              </button>
              <button
                type="button"
                onClick={() => {
                  setToolError('');
                  setOutputText(encodeURIComponent(rawInput));
                }}
                className="rounded-xl border border-white/15 bg-[#07101F] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
              >
                URL Encode
              </button>
              <button
                type="button"
                onClick={() => {
                  setToolError('');
                  try {
                    setOutputText(decodeURIComponent(rawInput));
                  } catch {
                    setToolError('Invalid URL-encoded string.');
                  }
                }}
                className="rounded-xl border border-white/15 bg-[#07101F] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
              >
                URL Decode
              </button>
            </>
          )}

          {toolMode === 'json' && (
            <>
              <button
                type="button"
                onClick={() => handleFormatJson(false)}
                className="rounded-xl bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Format &amp; Validate JSON
              </button>
              <button
                type="button"
                onClick={() => handleFormatJson(true)}
                className="rounded-xl border border-white/15 bg-[#07101F] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
              >
                Minify JSON
              </button>
            </>
          )}

          {toolMode === 'hash' && (
            <button
              type="button"
              onClick={() => void handleComputeSha256()}
              className="rounded-xl bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
            >
              Generate SHA-256 Digest
            </button>
          )}

          {toolMode === 'password' && (
            <>
              <button
                type="button"
                onClick={() => setOutputText(generateStrongPassword(20))}
                className="rounded-xl bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Generate 20-Char Password
              </button>
              <button
                type="button"
                onClick={() => setOutputText(generateStrongPassword(32))}
                className="rounded-xl border border-white/15 bg-[#07101F] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
              >
                Generate 32-Char Secret
              </button>
            </>
          )}
        </div>

        {toolError && (
          <p className="text-xs text-rose-400" role="alert">
            {toolError}
          </p>
        )}

        {urlInspection && (
          <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-slate-300">
                {urlInspection.protocol} · {urlInspection.hostname}
              </span>
              <span
                className={
                  urlInspection.riskLevel === 'Safe'
                    ? 'text-emerald-400 font-semibold'
                    : urlInspection.riskLevel === 'Caution'
                      ? 'text-amber-300 font-semibold'
                      : 'text-rose-400 font-semibold'
                }
              >
                <ShieldCheck className="inline h-3.5 w-3.5 mr-1" />
                {urlInspection.riskLevel}
              </span>
            </div>
            <ul className="space-y-1 text-slate-300">
              {urlInspection.signals.map((sig, i) => (
                <li key={i}>• {sig}</li>
              ))}
            </ul>
          </div>
        )}

        {outputText && toolMode !== 'url-check' && (
          <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-400">
                Output (Inside CTRL)
              </span>
              <button
                type="button"
                onClick={() => void handleCopyOutput()}
                className="inline-flex items-center gap-1 text-xs text-[#00E5FF] hover:underline cursor-pointer"
              >
                {copiedOut ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedOut ? 'Copied' : 'Copy Output'}</span>
              </button>
            </div>
            <pre className="text-xs font-mono text-emerald-300 whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
              {outputText}
            </pre>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Remote Mobile &amp; Computer Portal Connectors (Opened Inside CTRL)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspect external remote desktop endpoints or cyber reference labs safely inside CTRL&apos;s in-app viewer.
          </p>
        </div>
        <ToolGrid
          tools={REMOTE_CONTROL_TOOLS}
          columnsClass="lg:grid-cols-3"
          onOpenInApp={onOpenInApp}
        />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Cybersecurity Reference &amp; Endpoint Inspectors (Inside CTRL)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Probe security knowledge bases and check threat metadata without leaving CTRL.
          </p>
        </div>
        <ToolGrid
          tools={TOOLS_LIST}
          columnsClass="lg:grid-cols-4"
          onOpenInApp={onOpenInApp}
        />
      </section>
    </div>
  );
};

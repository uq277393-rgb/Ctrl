import React from 'react';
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
} from 'lucide-react';
import { REMOTE_CONTROL_TOOLS, TOOLS_LIST } from '../data/connectors';
import type { InAppViewerTarget, ToolItem } from '../types';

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
          {tool.domain}
        </p>
      </button>
    ))}
  </div>
);

interface ToolsPageProps {
  onOpenInApp?: (target: InAppViewerTarget) => void;
}

export const ToolsPage: React.FC<ToolsPageProps> = ({ onOpenInApp }) => {
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          System Control &amp; Cybersecurity Tools
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Inspect and launch remote desktop portals, mobile device managers, and
          cybersecurity platforms directly inside CTRL.
        </p>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Remote Mobile &amp; Computer Control Platforms
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Access your PC screen, Android files, mesh VPN, and device tools
            from inside CTRL.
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
            Cybersecurity Labs &amp; Threat Intelligence
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Practice labs, malware scanning, decoding, and security frameworks.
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

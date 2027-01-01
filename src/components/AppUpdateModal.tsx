import React, { useState } from 'react';
import { Check, Copy, RefreshCw, Sparkles, X } from 'lucide-react';

interface AppUpdateModalProps {
  open: boolean;
  latestVersion: string;
  releaseNotes: string;
  apkDownloadUrl?: string;
  isApplying: boolean;
  onUpdate: () => void;
  onSkip: () => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  open,
  latestVersion,
  releaseNotes,
  apkDownloadUrl,
  isApplying,
  onUpdate,
  onSkip,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ctrl-app-update-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050B14]/85 p-4 backdrop-blur-md"
    >
      <div className="ctrl-glass relative w-full max-w-md rounded-2xl border border-[#00E5FF]/45 bg-[#07101F]/95 p-6 shadow-[0_0_50px_rgba(0,229,255,0.22)] space-y-4">
        {/* Top-Right Cross Button for Skipping */}
        <button
          type="button"
          onClick={onSkip}
          aria-label="Skip app update"
          title="Skip this update"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3.5 pr-8">
          <div className="relative h-12 w-12 shrink-0 rounded-xl border border-[#00E5FF]/45 bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 p-1.5 flex items-center justify-center">
            <img
              src="/pwa-192x192.png"
              alt="CTRL App"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-lg object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#00E5FF]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Workspace Update Ready • v{latestVersion}</span>
            </div>
            <h2
              id="ctrl-app-update-title"
              className="mt-1 text-lg font-semibold text-white"
            >
              Refresh CTRL Workspace
            </h2>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          {releaseNotes}
        </p>

        <div className="rounded-xl border border-white/10 bg-[#050B14]/70 px-3.5 py-2.5 text-[11px] text-slate-400">
          Reloads your cached web workspace to apply the newest build, or click{' '}
          <strong className="text-slate-200">Skip</strong> to continue with your current session.
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={isApplying}
            onClick={onUpdate}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] shadow-lg hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${isApplying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isApplying ? 'Refreshing...' : 'Refresh Now'}</span>
          </button>

          {apkDownloadUrl && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(apkDownloadUrl);
                setCopiedUrl(true);
                window.setTimeout(() => setCopiedUrl(false), 1600);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors cursor-pointer"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSkip}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
};

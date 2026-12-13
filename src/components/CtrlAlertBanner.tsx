import React from 'react';
import { Bell, X } from 'lucide-react';

interface CtrlAlertBannerProps {
  message: string | null;
  onDismiss: () => void;
}

export const CtrlAlertBanner: React.FC<CtrlAlertBannerProps> = ({
  message,
  onDismiss,
}) => {
  if (!message) return null;

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-labelledby="ctrl-alert-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B14]/70 backdrop-blur-sm p-4"
      onClick={onDismiss}
    >
      <div
        className="ctrl-glass w-full max-w-md rounded-2xl p-6 border border-[#00E5FF]/30 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/25">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="ctrl-alert-title"
                className="text-base font-semibold text-white"
              >
                CTRL System Alert
              </h2>
              <p className="mt-1.5 text-sm text-slate-200 break-words">
                {message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close alert"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

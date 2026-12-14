import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const InstallInstructionsModal: React.FC<{
  isIOS: boolean;
  onClose: () => void;
}> = ({ isIOS, onClose }) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Download CTRL App for Quick Access"
    className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B14]/85 p-4 backdrop-blur-sm"
  >
    <div className="ctrl-glass w-full max-w-md rounded-2xl border border-[#00E5FF]/35 p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="CTRL App Icon"
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-xl border border-[#00E5FF]/35 object-cover shrink-0"
          />
          <div>
            <h2 className="text-base font-semibold text-white">
              Download CTRL App for Quick Access
            </h2>
            <p className="text-xs text-slate-400">
              Launch standalone anytime while keeping browser links separate.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close download instructions"
          className="text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {isIOS ? (
        <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
          <li>
            Tap the <strong className="text-white">Share</strong> button in
            Safari&apos;s toolbar.
          </li>
          <li>
            Scroll down and tap{' '}
            <strong className="text-white">Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong className="text-white">Add</strong> to install CTRL with
            its animated launch screen.
          </li>
        </ol>
      ) : (
        <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
          <li>
            Open your browser menu (<strong className="text-white">&#8942;</strong>{' '}
            in Chrome/Edge on Android or Desktop).
          </li>
          <li>
            Select <strong className="text-white">Install app</strong> or{' '}
            <strong className="text-white">Add to Home screen</strong>.
          </li>
          <li>
            Opening the website link in your browser will continue to open in
            your browser, while the installed icon launches the CTRL App.
          </li>
        </ol>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] py-2.5 text-xs font-semibold text-[#050B14] cursor-pointer"
      >
        Got It
      </button>
    </div>
  </div>
);

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Download App for Quick Access"
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF]/20 to-[#7B61FF]/20 border border-[#00E5FF]/45 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:from-[#00E5FF]/30 hover:to-[#7B61FF]/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
      >
        <img
          src="/pwa-192x192.png"
          alt=""
          referrerPolicy="no-referrer"
          className="h-4 w-4 rounded object-cover"
        />
        <Download className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
        <span className="hidden sm:inline">Download App</span>
      </button>

      {showGuide && (
        <InstallInstructionsModal
          isIOS={isIOS}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

interface PWAInstallBannerProps {
  compact?: boolean;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  const handleDownload = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  if (compact) {
    return (
      <>
        <div className="rounded-xl border border-[#00E5FF]/30 bg-gradient-to-r from-[#00E5FF]/10 via-[#0A1322] to-[#7B61FF]/10 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="CTRL App Icon"
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl border border-[#00E5FF]/40 shadow-[0_0_20px_rgba(0,229,255,0.2)] object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                Download App for Quick Access
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                Install CTRL on phone or desktop
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download</span>
          </button>
        </div>
        {showGuide && (
          <InstallInstructionsModal
            isIOS={isIOS}
            onClose={() => setShowGuide(false)}
          />
        )}
      </>
    );
  }

  return (
    <>
      <section
        aria-label="Download CTRL App"
        className="ctrl-glass rounded-2xl border border-[#00E5FF]/30 bg-gradient-to-r from-[#00E5FF]/[0.09] via-[#0A1322] to-[#7B61FF]/[0.1] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-16 w-16 shrink-0 rounded-2xl border border-[#00E5FF]/45 bg-[#050B14] p-1 shadow-[0_0_28px_rgba(0,229,255,0.25)]">
            <img
              src="/pwa-192x192.png"
              alt="CTRL App Launcher Icon"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-xl object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[#00E5FF]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>STANDALONE APP READY</span>
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-white">
              Download App for Quick Access
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
              Install the CTRL app with one tap for instant offline access and
              dedicated launcher — your regular website links stay in your browser.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] shadow-lg hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download App</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Hide install card"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {showGuide && (
        <InstallInstructionsModal
          isIOS={isIOS}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-[#0A1322]/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-2xl"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
      <span>Offline Mode — CTRL cached workspace active</span>
    </div>
  );
};

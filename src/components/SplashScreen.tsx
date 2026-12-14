import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 1750);
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 2200);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-label="Launching CTRL"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050B14] px-6 transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient Radial Aura */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00E5FF]/15 blur-[130px] animate-pulse" />
        <div className="absolute left-1/2 top-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7B61FF]/20 blur-[110px]" />
      </div>

      <div className="relative flex flex-col items-center text-center max-w-md space-y-6">
        {/* Orbital Rings & Center App Icon */}
        <div className="relative flex h-36 w-36 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border border-[#00E5FF]/35 border-t-[#00E5FF] animate-spin"
            style={{ animationDuration: '3.2s' }}
          />
          <div
            className="absolute inset-3 rounded-full border border-[#7B61FF]/40 border-b-[#7B61FF] animate-spin"
            style={{ animationDuration: '2.2s', animationDirection: 'reverse' }}
          />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#00E5FF]/45 bg-[#0A1322] shadow-[0_0_45px_rgba(0,229,255,0.3)] overflow-hidden">
            <img
              src="/pwa-192x192.png"
              alt="CTRL App Icon"
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-2xl object-cover"
            />
          </div>
        </div>

        {/* Brand & Vision Title */}
        <div className="space-y-2">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[0.2em] text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-white to-[#7B61FF]">
            CTRL
          </h1>
          <p className="text-xs sm:text-sm font-mono uppercase tracking-[0.22em] text-[#00E5FF]">
            Universal Technology Intelligence
          </p>
          <p className="text-sm text-slate-300 font-medium pt-1">
            Make Every Technology Work Together
          </p>
        </div>

        {/* Animated Boot Progress Beam */}
        <div className="w-56 sm:w-64 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] via-[#38BDF8] to-[#7B61FF] transition-all duration-[1650ms] ease-out"
            style={{ width: fading ? '100%' : '92%' }}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setFading(true);
            window.setTimeout(onComplete, 180);
          }}
          className="text-xs font-mono text-slate-500 hover:text-[#00E5FF] transition-colors cursor-pointer"
        >
          Enter Workspace &rarr;
        </button>
      </div>
    </div>
  );
};

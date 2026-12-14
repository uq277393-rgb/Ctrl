import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, ShieldCheck, Copy, Check, AlertTriangle } from 'lucide-react';
import { PWAInstallBanner } from './PWAInstallButton';

interface LoginModalProps {
  onLogin: (name: string) => void;
  onGoogleLogin: () => Promise<void>;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  onLogin,
  onGoogleLogin,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState('');
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setError('Please enter your name to continue.');
      inputRef.current?.focus();
      return;
    }
    setError('');
    setUnauthorizedHost(null);
    onLogin(trimmed);
  };

  const handleGoogle = async () => {
    setError('');
    setUnauthorizedHost(null);
    setGoogleBusy(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMessage = err instanceof Error ? err.message : String(err || '');

      if (
        code.includes('unauthorized-domain') ||
        rawMessage.includes('auth/unauthorized-domain')
      ) {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'current domain';
        setUnauthorizedHost(host);
        setError(
          `This preview domain (${host}) needs authorization in Firebase Authentication before Google popup sign-in can complete.`
        );
      } else if (
        code.includes('popup-blocked') ||
        rawMessage.includes('popup-blocked')
      ) {
        setError(
          'Browser blocked the Google sign-in popup. Please allow popups for this site or continue with an operator name below.'
        );
      } else if (
        code.includes('popup-closed-by-user') ||
        rawMessage.includes('popup-closed-by-user')
      ) {
        setError('Google sign-in popup was closed before completing.');
      } else {
        setError(rawMessage || 'Google sign-in was cancelled or blocked.');
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleCopyHost = async () => {
    if (!unauthorizedHost) return;
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B14]/90 backdrop-blur-md p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ctrl-login-heading"
    >
      {/* Ambient subtle radial glow */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute left-1/2 top-1/3 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00E5FF]/10 blur-[120px]" />
        <div className="absolute left-1/2 top-2/3 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7B61FF]/12 blur-[120px]" />
      </div>

      <div className="ctrl-glass relative w-full max-w-md rounded-2xl overflow-hidden my-auto">
        {/* Future Vision Header Artwork */}
        <div className="relative h-28 w-full overflow-hidden bg-[#050B14]">
          <img
            src="/src/assets/images/ctrl_universal_nexus_1797187966460.jpg"
            alt="CTRL universal connected technology nexus"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1322] via-[#0A1322]/45 to-transparent" />
        </div>

        <div className="p-6 sm:p-8 pt-4 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/20 border border-[#00E5FF]/30">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z"
                  stroke="#00E5FF"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12" r="3" fill="#7B61FF" />
              </svg>
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">
                CTRL
              </p>
              <p className="text-xs text-slate-400">
                Universal Technology Intelligence
              </p>
            </div>
          </div>

          <div>
            <h1
              id="ctrl-login-heading"
              className="text-2xl font-semibold tracking-tight text-white mb-1.5"
            >
              Sign in to CTRL
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Sign in with your Google account to sync your CTRL workspace across
              devices, or enter an operator name to start right away.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleBusy}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 text-[#050B14]" aria-hidden="true" />
            <span>{googleBusy ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          {unauthorizedHost && (
            <div
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100 space-y-2"
              role="alert"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  Add this domain under{' '}
                  <strong className="text-white">
                    Firebase Authentication &rarr; Settings &rarr; Authorized domains
                  </strong>
                  , or approve the Firebase setup prompt:
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#050B14]/80 border border-white/10 px-2.5 py-1.5 font-mono text-[11px] text-[#00E5FF]">
                <span className="truncate">{unauthorizedHost}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyHost()}
                  className="inline-flex items-center gap-1 shrink-0 text-slate-200 hover:text-white cursor-pointer"
                >
                  {copiedHost ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedHost ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/10" />
            <span className="mx-3 shrink-0 text-xs text-slate-500">
              or continue as operator
            </span>
            <div className="flex-grow border-t border-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="ctrl-username-input" className="sr-only">
                Your Name
              </label>
              <input
                ref={inputRef}
                id="ctrl-username-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter Your Name (e.g. Boss)"
                autoComplete="name"
                className="w-full rounded-xl bg-[#07101F] border border-white/12 px-4 py-3 text-base text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
              />
              {error && !unauthorizedHost && (
                <p className="mt-2 text-xs text-rose-400" role="alert">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-3 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer whitespace-nowrap"
            >
              <span>Enter Command Center</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <PWAInstallBanner compact />
        </div>
      </div>
    </div>
  );
};

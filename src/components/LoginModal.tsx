import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';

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
    onLogin(trimmed);
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.'
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B14]/90 backdrop-blur-md p-4"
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

      <div className="ctrl-glass relative w-full max-w-md rounded-2xl p-6 sm:p-8 space-y-5">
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
            devices, or enter an operator name to start locally.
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
            {error && (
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
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck, LogOut, User, KeyRound } from 'lucide-react';
import {
  LOCKOUT_SECONDS,
  MAX_PIN_ATTEMPTS,
  verifyPinAgainstConfig,
  type StoredAppPinConfig,
} from '../utils/appPin';

interface AppPinLockScreenProps {
  mode: 'unlock' | 'setup';
  userName: string;
  userEmail?: string | null;
  avatarUrl?: string | null;
  pinConfig?: StoredAppPinConfig | null;
  onUnlock?: () => void;
  onUpdatePinConfig?: (next: StoredAppPinConfig) => void;
  onSetupComplete?: (pin: string, pinLength: 4 | 6) => Promise<void>;
  onSkipSetup?: () => void;
  onForgotLogout?: () => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

export const AppPinLockScreen: React.FC<AppPinLockScreenProps> = ({
  mode,
  userName,
  userEmail,
  avatarUrl,
  pinConfig,
  onUnlock,
  onUpdatePinConfig,
  onSetupComplete,
  onSkipSetup,
  onForgotLogout,
}) => {
  const [pinLength, setPinLength] = useState<4 | 6>(
    mode === 'unlock' ? pinConfig?.pinLength || 4 : 4
  );
  const [setupStep, setSetupStep] = useState<'create' | 'confirm'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [confirmForgot, setConfirmForgot] = useState(false);

  useEffect(() => {
    if (mode === 'unlock' && pinConfig?.pinLength) {
      setPinLength(pinConfig.pinLength);
    }
  }, [mode, pinConfig?.pinLength]);

  useEffect(() => {
    if (mode !== 'unlock' || !pinConfig?.lockedUntilMs) {
      setCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(
        0,
        Math.ceil((pinConfig.lockedUntilMs - Date.now()) / 1000)
      );
      setCooldownSec(rem);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [mode, pinConfig?.lockedUntilMs]);

  const submitPin = useCallback(
    async (value: string) => {
      if (value.length !== pinLength || checking) return;

      if (mode === 'setup') {
        if (setupStep === 'create') {
          setFirstPin(value);
          setDigits('');
          setError('');
          setSetupStep('confirm');
          return;
        }
        if (value !== firstPin) {
          setError('PINs did not match. Please try again.');
          setDigits('');
          setFirstPin('');
          setSetupStep('create');
          return;
        }
        setChecking(true);
        setError('');
        try {
          await onSetupComplete?.(value, pinLength);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : 'Could not save your PIN.'
          );
          setDigits('');
          setFirstPin('');
          setSetupStep('create');
        } finally {
          setChecking(false);
        }
        return;
      }

      if (!pinConfig) return;
      if (pinConfig.lockedUntilMs > Date.now()) {
        return;
      }

      setChecking(true);
      setError('');
      try {
        const ok = await verifyPinAgainstConfig(value, pinConfig);
        if (ok) {
          onUpdatePinConfig?.({
            ...pinConfig,
            failedAttempts: 0,
            lockedUntilMs: 0,
          });
          onUnlock?.();
        } else {
          const nextAttempts = (pinConfig.failedAttempts || 0) + 1;
          const lockedOut = nextAttempts >= MAX_PIN_ATTEMPTS;
          onUpdatePinConfig?.({
            ...pinConfig,
            failedAttempts: lockedOut ? 0 : nextAttempts,
            lockedUntilMs: lockedOut ? Date.now() + LOCKOUT_SECONDS * 1000 : 0,
          });
          setDigits('');
          setError(
            lockedOut
              ? `Too many wrong attempts. Locked for ${LOCKOUT_SECONDS}s.`
              : `Incorrect PIN. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) left.`
          );
        }
      } finally {
        setChecking(false);
      }
    },
    [
      pinLength,
      checking,
      mode,
      setupStep,
      firstPin,
      pinConfig,
      onSetupComplete,
      onUpdatePinConfig,
      onUnlock,
    ]
  );

  const handleDigit = useCallback(
    (d: string) => {
      if (checking || cooldownSec > 0) return;
      setError('');
      setDigits((prev) => {
        if (prev.length >= pinLength) return prev;
        const next = prev + d;
        if (next.length === pinLength) {
          window.setTimeout(() => {
            void submitPin(next);
          }, 90);
        }
        return next;
      });
    },
    [checking, cooldownSec, pinLength, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (checking || cooldownSec > 0) return;
    setError('');
    setDigits((prev) => prev.slice(0, -1));
  }, [checking, cooldownSec]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter' && digits.length === pinLength) {
        e.preventDefault();
        void submitPin(digits);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace, digits, pinLength, submitPin]);

  const title =
    mode === 'setup'
      ? setupStep === 'create'
        ? 'Set Your App Security PIN'
        : 'Confirm Your Security PIN'
      : 'Enter Security PIN';

  const subtitle =
    mode === 'setup'
      ? setupStep === 'create'
        ? `Choose a ${pinLength}-digit PIN required whenever you re-open CTRL.`
        : 'Re-enter the same PIN to activate App Lock.'
      : cooldownSec > 0
        ? `Temporarily locked. Try again in ${cooldownSec}s.`
        : `Enter your ${pinLength}-digit PIN to unlock your CTRL workspace.`;

  return (
    <div className="min-h-screen bg-[#050B14] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
      >
        <div className="absolute -top-32 left-1/3 h-80 w-80 rounded-full bg-[#00E5FF]/10 blur-[130px]" />
        <div className="absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-[#7B61FF]/12 blur-[130px]" />
      </div>

      <div className="ctrl-glass relative w-full max-w-sm rounded-3xl border border-white/12 bg-[#07101F]/90 p-6 sm:p-7 shadow-2xl space-y-5 text-center">
        {/* Identity & Icon */}
        <div className="flex flex-col items-center space-y-3">
          <div className="relative">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={userName}
                className="h-16 w-16 rounded-2xl object-cover border-2 border-[#00E5FF]/40"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 border border-[#00E5FF]/35 text-[#00E5FF]">
                {mode === 'setup' ? (
                  <KeyRound className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <User className="h-7 w-7" aria-hidden="true" />
                )}
              </div>
            )}
            <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#050B14] border border-[#00E5FF]/45 text-[#00E5FF]">
              {mode === 'setup' ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-white">{title}</h1>
            <p className="text-xs text-slate-400">{subtitle}</p>
            <p className="text-[11px] font-mono text-[#00E5FF] truncate max-w-[260px] mx-auto">
              {userEmail || userName}
            </p>
          </div>
        </div>

        {/* Length Picker in Setup Step 1 */}
        {mode === 'setup' && setupStep === 'create' && (
          <div className="grid grid-cols-2 gap-2">
            {([4, 6] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => {
                  setPinLength(len);
                  setDigits('');
                  setError('');
                }}
                className={`rounded-xl py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  pinLength === len
                    ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]'
                    : 'border border-white/10 bg-[#050B14]/70 text-slate-300 hover:text-white'
                }`}
              >
                {len}-Digit PIN
              </button>
            ))}
          </div>
        )}

        {/* Masked PIN Dots */}
        <div
          className="flex items-center justify-center gap-3.5 py-2"
          aria-label={`Entered ${digits.length} of ${pinLength} digits`}
        >
          {Array.from({ length: pinLength }).map((_, idx) => {
            const filled = idx < digits.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                  filled
                    ? 'bg-[#00E5FF] scale-110 shadow-[0_0_12px_rgba(0,229,255,0.65)]'
                    : 'border border-white/25 bg-white/5'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </p>
        )}

        {/* Tactile Numeric Keypad */}
        <div className="space-y-2.5 pt-1">
          {KEYPAD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-3 gap-2.5">
              {row.map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={checking || cooldownSec > 0}
                  onClick={() => handleDigit(num)}
                  className="h-14 rounded-2xl border border-white/10 bg-[#050B14]/80 text-xl font-semibold text-white hover:border-[#00E5FF]/45 hover:bg-[#00E5FF]/10 active:scale-95 transition-all disabled:opacity-40 cursor-pointer select-none"
                >
                  {num}
                </button>
              ))}
            </div>
          ))}

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={checking || cooldownSec > 0 || digits.length === 0}
              onClick={() => {
                setDigits('');
                setError('');
              }}
              className="h-14 rounded-2xl border border-white/8 bg-[#050B14]/60 text-xs font-medium text-slate-400 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={checking || cooldownSec > 0}
              onClick={() => handleDigit('0')}
              className="h-14 rounded-2xl border border-white/10 bg-[#050B14]/80 text-xl font-semibold text-white hover:border-[#00E5FF]/45 hover:bg-[#00E5FF]/10 active:scale-95 transition-all disabled:opacity-40 cursor-pointer select-none"
            >
              0
            </button>
            <button
              type="button"
              disabled={checking || cooldownSec > 0 || digits.length === 0}
              onClick={handleBackspace}
              aria-label="Delete last digit"
              className="h-14 rounded-2xl border border-white/8 bg-[#050B14]/60 flex items-center justify-center text-slate-300 hover:border-[#00E5FF]/40 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <Delete className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="pt-2 border-t border-white/8 flex flex-col gap-2">
          {mode === 'setup' && onSkipSetup && (
            <button
              type="button"
              onClick={onSkipSetup}
              className="text-xs text-slate-400 hover:text-[#00E5FF] cursor-pointer py-1"
            >
              Skip for now (set later in Profile)
            </button>
          )}
          {mode === 'unlock' && onForgotLogout && !confirmForgot && (
            <button
              type="button"
              onClick={() => setConfirmForgot(true)}
              className="text-xs text-slate-400 hover:text-rose-300 cursor-pointer py-1"
            >
              Forgot PIN? Sign out to reset
            </button>
          )}
          {mode === 'unlock' && onForgotLogout && confirmForgot && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-2">
              <p className="text-[11px] text-rose-100">
                Sign out and remove the local App PIN? You will sign back in
                with your account to create a new PIN.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmForgot(false)}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onForgotLogout}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-400 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  <span>Sign Out &amp; Reset PIN</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

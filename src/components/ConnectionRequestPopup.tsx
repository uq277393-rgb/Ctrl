import React, { useEffect, useState } from 'react';
import {
  Laptop,
  Smartphone,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { ConsentCheckbox } from './ConsentCheckbox';
import type { ConnectRequestRecord, DetectedDeviceMode } from '../types';

interface ConnectionRequestPopupProps {
  request: ConnectRequestRecord | null;
  currentMode: DetectedDeviceMode;
  defaultDeviceName: string;
  isSubmitting: boolean;
  error: string;
  onApprove: (payload: {
    request: ConnectRequestRecord;
    deviceName: string;
    permissionConsent: boolean;
    userAgreementAccepted: boolean;
  }) => Promise<void>;
  onDecline: (request: ConnectRequestRecord) => Promise<void>;
}

export const ConnectionRequestPopup: React.FC<ConnectionRequestPopupProps> = ({
  request,
  currentMode,
  defaultDeviceName,
  isSubmitting,
  error,
  onApprove,
  onDecline,
}) => {
  const [deviceName, setDeviceName] = useState(defaultDeviceName);
  const [permissionConsent, setPermissionConsent] = useState(false);
  const [userAgreementAccepted, setUserAgreementAccepted] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  useEffect(() => {
    if (!request) return;
    setDeviceName(defaultDeviceName);
    setPermissionConsent(false);
    setUserAgreementAccepted(false);
  }, [request, defaultDeviceName]);

  useEffect(() => {
    if (!request) {
      setRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.parse(request.expiresAt) - Date.now()) / 1000)
      );
      setRemainingSeconds(diff);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [request]);

  if (!request) return null;

  const isExpired = remainingSeconds <= 0;
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formattedTimer = `${mins}:${String(secs).padStart(2, '0')}`;
  const canConfirm =
    !isExpired &&
    !isSubmitting &&
    permissionConsent &&
    userAgreementAccepted &&
    deviceName.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ctrl-connect-popup-title"
    >
      <div className="ctrl-glass w-full max-w-lg rounded-2xl border border-[#00E5FF]/40 bg-[#07101F]/95 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#050B14]/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#00E5FF]">
              {currentMode === 'desktop' ? (
                <Laptop className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="ctrl-connect-popup-title"
                className="text-base font-semibold text-white"
              >
                Confirm Device Connection
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Same-account pairing request · Expires in{' '}
                <span className="font-mono text-[#00E5FF]">{formattedTimer}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void onDecline(request)}
            aria-label="Decline connection request"
            className="rounded-lg border border-white/12 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-200 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-white/10 bg-[#050B14]/75 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Requested By (Your Account)
              </p>
              <p className="text-sm font-semibold text-white truncate">
                {request.requesterDeviceLabel}
              </p>
              <p className="text-xs text-[#00E5FF] font-mono truncate">
                {request.ownerEmail || request.ownerName} ·{' '}
                {request.requesterMode === 'mobile' ? 'Mobile Mode' : 'Desktop Mode'}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-center shrink-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-emerald-300">
                Match Code
              </p>
              <p className="font-mono text-lg font-bold tracking-[0.2em] text-white">
                {request.verificationCode}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#050B14]/50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-300">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#00E5FF] mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Only confirm if the 6-digit code matches the screen where you
              clicked Connect. Connecting shares browser session status, alerts,
              and companion sync inside your own account only. You can
              disconnect anytime.
            </p>
          </div>

          <div>
            <label
              htmlFor="connect-popup-device-name"
              className="block text-xs text-slate-400 mb-1"
            >
              Name for this {currentMode === 'desktop' ? 'Laptop / PC' : 'Phone'}
            </label>
            <input
              id="connect-popup-device-name"
              type="text"
              maxLength={80}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder={
                currentMode === 'desktop' ? 'My Windows Laptop' : 'My Phone'
              }
              className="w-full rounded-xl bg-[#050B14] border border-white/12 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
            />
          </div>

          <div className="space-y-2.5">
            <ConsentCheckbox
              id="popup-permission-consent"
              checked={permissionConsent}
              onChange={setPermissionConsent}
              title="User Device Permission (Required):"
              description="I explicitly allow this browser session to pair with my signed-in CTRL account and exchange workspace status & alerts."
            />
            <ConsentCheckbox
              id="popup-user-agreement"
              checked={userAgreementAccepted}
              onChange={setUserAgreementAccepted}
              title="User Agreement (Required):"
              description="I confirm this is my own authorized device and accept the CTRL Terms of Service and Privacy Policy. I can disconnect at any time."
            />
          </div>

          {isExpired && (
            <p
              role="alert"
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>This request expired. Send a new request from your other device.</span>
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
            >
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-4 border-t border-white/10 bg-[#050B14]/80">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void onDecline(request)}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-200 cursor-pointer"
          >
            Decline
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() =>
              void onApprove({
                request,
                deviceName: deviceName.trim(),
                permissionConsent,
                userAgreementAccepted,
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Connecting...' : 'Confirm & Connect'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

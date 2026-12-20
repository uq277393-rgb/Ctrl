import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ShieldCheck,
  Copy,
  Check,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Terminal,
  Workflow,
  Lock,
  Smartphone,
  FileText,
  Scale,
  Info,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';

export type PublicPageView = 'home' | 'about' | 'privacy' | 'terms';

interface LoginModalProps {
  onLogin: (name: string) => void;
  onGoogleLogin: () => Promise<void>;
  onGoogleRedirectLogin: () => Promise<void>;
  externalGoogleError?: string;
}

function detectInitialPublicView(): PublicPageView {
  if (typeof window === 'undefined') return 'home';
  const p = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (p === '/privacy') return 'privacy';
  if (p === '/terms') return 'terms';
  if (p === '/about') return 'about';
  return 'home';
}

export const LoginModal: React.FC<LoginModalProps> = ({
  onLogin,
  onGoogleLogin,
  onGoogleRedirectLogin,
  externalGoogleError,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [formError, setFormError] = useState('');
  const [googleError, setGoogleError] = useState('');
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(false);
  const [agreementChecked, setAgreementChecked] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [publicView, setPublicView] = useState<PublicPageView>(detectInitialPublicView);
  const inputRef = useRef<HTMLInputElement>(null);

  const ensureConsentsAccepted = (): boolean => {
    if (!permissionChecked || !agreementChecked) {
      setConsentError(
        'Please tick both the User Permission and User Agreement checkboxes before continuing.'
      );
      return false;
    }
    setConsentError('');
    return true;
  };

  const navigatePublicView = (next: PublicPageView) => {
    setPublicView(next);
    if (typeof window !== 'undefined') {
      const targetPath = next === 'home' ? '/' : `/${next}`;
      if (window.location.pathname !== targetPath) {
        try {
          window.history.pushState({ ctrlPublicView: next }, '', targetPath);
        } catch {
          // Ignore sandbox history errors
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const onPop = () => {
      setPublicView(detectInitialPublicView());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const classifyGoogleError = (rawMessage: string, code = '') => {
    const combined = `${code} ${rawMessage}`;
    if (
      combined.includes('unauthorized-domain') ||
      combined.includes('auth/unauthorized-domain')
    ) {
      const host =
        typeof window !== 'undefined'
          ? window.location.hostname
          : 'current domain';
      setUnauthorizedHost(host);
      setGoogleError(
        `Domain "${host}" is not authorized yet in active Firebase project "${FIREBASE_PROJECT_ID}".`
      );
      return;
    }
    if (combined.includes('popup-blocked')) {
      setGoogleError(
        'Popup was blocked by browser. Use the Redirect Sign-In button below or enter a Workspace Name.'
      );
      return;
    }
    if (combined.includes('popup-closed-by-user')) {
      setGoogleError(
        'Google popup closed before sign-in finished. Try again or use Redirect Sign-In below.'
      );
      return;
    }
    if (combined.includes('network-request-failed')) {
      setGoogleError(
        'Network error reaching Google Auth. Check internet connection or ad-blocker and try again.'
      );
      return;
    }
    setGoogleError(
      rawMessage ||
        'Google sign-in could not complete. Try Redirect Sign-In or Workspace Name below.'
    );
  };

  useEffect(() => {
    if (externalGoogleError) {
      classifyGoogleError(externalGoogleError);
    }
  }, [externalGoogleError]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConsentsAccepted()) return;
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setFormError('Please enter your display name to continue.');
      inputRef.current?.focus();
      return;
    }
    setFormError('');
    setGoogleError('');
    setUnauthorizedHost(null);
    onLogin(trimmed);
  };

  const handleGoogle = async () => {
    if (!ensureConsentsAccepted()) return;
    setFormError('');
    setGoogleError('');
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
      classifyGoogleError(rawMessage, code);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleRedirect = async () => {
    if (!ensureConsentsAccepted()) return;
    setFormError('');
    setGoogleError('');
    setUnauthorizedHost(null);
    setGoogleBusy(true);
    try {
      await onGoogleRedirectLogin();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMessage = err instanceof Error ? err.message : String(err || '');
      classifyGoogleError(rawMessage, code);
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
    <div className="min-h-screen bg-[#050B14] text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Subtle Ambient Background */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute left-1/4 top-1/4 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00E5FF]/8 blur-[120px]" />
        <div className="absolute right-1/4 top-2/3 h-72 w-72 rounded-full bg-[#7B61FF]/10 blur-[120px]" />
      </div>

      {/* Transparent Public Navigation Header */}
      <header className="relative z-10 border-b border-white/10 bg-[#050B14]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={() => navigatePublicView('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/20 border border-[#00E5FF]/35">
              <svg
                width="18"
                height="18"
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
              <span className="text-sm font-semibold tracking-tight text-white block">
                CTRL Platform
              </span>
              <span className="text-[11px] text-slate-400 block">
                Developer Workspace &amp; Automation
              </span>
            </div>
          </button>

          <nav
            aria-label="Public site navigation"
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
          >
            {(
              [
                { id: 'home', label: 'Overview & Sign In' },
                { id: 'about', label: 'About' },
                { id: 'privacy', label: 'Privacy Policy' },
                { id: 'terms', label: 'Terms of Service' },
              ] as const
            ).map((item) => {
              const active = publicView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigatePublicView(item.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF]'
                      : 'text-slate-300 hover:text-white border border-transparent hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-8 sm:py-12">
        {publicView === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Clear Product Information & Consent Disclosures */}
            <section className="lg:col-span-7 space-y-6">
              <div className="ctrl-glass rounded-2xl overflow-hidden border border-white/10">
                <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-[#050B14]">
                  <img
                    src="/src/assets/images/ctrl_universal_nexus_1797187966460.jpg"
                    alt="CTRL developer workspace infrastructure visual"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/og-card.jpg';
                    }}
                    className="h-full w-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07101F] via-[#07101F]/40 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5">
                    <span className="inline-block rounded-md bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-2.5 py-0.5 text-[11px] font-mono text-[#00E5FF]">
                      WEB WORKSPACE · NO EXTERNAL INSTALLERS REQUIRED
                    </span>
                    <h1
                      id="ctrl-login-heading"
                      className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-white"
                    >
                      CTRL Developer Workspace &amp; Operations Hub
                    </h1>
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <p className="text-sm text-slate-300 leading-relaxed">
                    CTRL is a unified browser-based workspace built for engineers
                    and technical operators to organize projects, schedule
                    webhook automations, manage authorized Linux servers via
                    Web-SSH, monitor MQTT telemetry, and connect their own
                    personal companion devices via explicit 6-digit PIN
                    verification.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#00E5FF]">
                        <Terminal className="h-4 w-4" aria-hidden="true" />
                        <span>Infrastructure &amp; IoT</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Connect to servers you own via Web-SSH, probe public
                        HTTPS APIs, and inspect MQTT telemetry channels.
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#7B61FF]">
                        <Workflow className="h-4 w-4" aria-hidden="true" />
                        <span>Tasks, Projects &amp; Webhooks</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Track milestones, manage quick notes, and schedule
                        authenticated webhook workflows cleanly.
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                        <Smartphone className="h-4 w-4" aria-hidden="true" />
                        <span>Owner-Consented Pairing</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Companion device links require physical user initiation
                        and a time-limited 6-digit verification PIN.
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                        <Lock className="h-4 w-4" aria-hidden="true" />
                        <span>Browser-Local Cryptography</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Sensitive workspace notes use client-side WebCrypto
                        AES-256-GCM before optional cloud sync.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Column: Transparent Sign-In Card */}
            <section
              aria-labelledby="ctrl-signin-card-title"
              className="lg:col-span-5 ctrl-glass rounded-2xl border border-white/12 p-6 sm:p-7 space-y-5"
            >
              <div>
                <h2
                  id="ctrl-signin-card-title"
                  className="text-xl font-semibold tracking-tight text-white"
                >
                  Open Your Workspace
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Authenticate using official Google Sign-In (Firebase Auth) to
                  sync across devices, or enter a local workspace display name
                  to explore immediately without an account.
                </p>
              </div>

              <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#07101F]/80 p-3.5">
                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permissionChecked}
                    onChange={(e) => {
                      setPermissionChecked(e.target.checked);
                      if (consentError) setConsentError('');
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#00E5FF] shrink-0"
                  />
                  <span>
                    <strong className="text-white">User Permission (Required):</strong>{' '}
                    I confirm I will only connect devices, servers, and services
                    that I personally own or have explicit authorization to manage.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreementChecked}
                    onChange={(e) => {
                      setAgreementChecked(e.target.checked);
                      if (consentError) setConsentError('');
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#00E5FF] shrink-0"
                  />
                  <span>
                    <strong className="text-white">User Agreement (Required):</strong>{' '}
                    I have read and agree to the{' '}
                    <button
                      type="button"
                      onClick={() => navigatePublicView('terms')}
                      className="text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      Terms of Service
                    </button>{' '}
                    and{' '}
                    <button
                      type="button"
                      onClick={() => navigatePublicView('privacy')}
                      className="text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      Privacy Policy
                    </button>
                    .
                  </span>
                </label>

                {consentError && (
                  <p className="text-[11px] text-rose-300 pt-0.5" role="alert">
                    {consentError}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={googleBusy || !permissionChecked || !agreementChecked}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4 text-[#050B14]" aria-hidden="true" />
                  <span>{googleBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleGoogleRedirect()}
                  disabled={googleBusy || !permissionChecked || !agreementChecked}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#07101F] px-4 py-2.5 text-xs font-medium text-slate-300 hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mobile Browser? Use Google Redirect Sign-In</span>
                </button>
              </div>

              {googleError && !unauthorizedHost && (
                <p
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed"
                  role="alert"
                >
                  {googleError}
                </p>
              )}

              {unauthorizedHost && (
                <div
                  className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100 space-y-2.5"
                  role="alert"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="h-4 w-4 text-amber-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="leading-relaxed">
                        Add this domain inside Firebase project{' '}
                        <strong className="font-mono text-[#00E5FF]">
                          {FIREBASE_PROJECT_ID}
                        </strong>{' '}
                        under{' '}
                        <strong className="text-white">
                          Authentication &rarr; Settings &rarr; Authorized domains
                        </strong>
                        :
                      </p>
                    </div>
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
                  <a
                    href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#00E5FF] hover:underline"
                  >
                    <span>Open Firebase Authorized Domains</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 shrink-0 text-xs text-slate-500">
                  or start a local workspace session
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="ctrl-username-input"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Display Name (no password required)
                  </label>
                  <input
                    ref={inputRef}
                    id="ctrl-username-input"
                    type="text"
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Enter your name (e.g. Alex)"
                    autoComplete="name"
                    className="w-full rounded-xl bg-[#07101F] border border-white/12 px-4 py-3 text-base text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                  />
                  {formError && (
                    <p className="mt-2 text-xs text-rose-400" role="alert">
                      {formError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!permissionChecked || !agreementChecked}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-3 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer whitespace-nowrap"
                >
                  <span>Open Local Workspace</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-white/8">
                By continuing, you agree to our{' '}
                <button
                  type="button"
                  onClick={() => navigatePublicView('terms')}
                  className="text-[#00E5FF] hover:underline cursor-pointer"
                >
                  Terms of Service
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => navigatePublicView('privacy')}
                  className="text-[#00E5FF] hover:underline cursor-pointer"
                >
                  Privacy Policy
                </button>
                . CTRL never asks for external passwords on this form.
              </p>
            </section>
          </div>
        )}

        {publicView === 'about' && (
          <article className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 max-w-4xl mx-auto space-y-5">
            <div className="flex items-center gap-3">
              <Info className="h-6 w-6 text-[#00E5FF]" aria-hidden="true" />
              <h1 className="text-2xl font-semibold text-white">About CTRL Platform</h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              CTRL is an independent developer productivity and operations web
              application operated by Zohaib Qureshi (<a href="mailto:qzohaib489@gmail.com" className="text-[#00E5FF] hover:underline">qzohaib489@gmail.com</a>).
              It brings daily task planning, project milestones, server
              administration (Web-SSH), IoT MQTT telemetry, and webhook
              scheduling into a single workspace.
            </p>
            <h2 className="text-base font-semibold text-white pt-2">
              Explicit Owner Authorization Model
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every device companion, SSH endpoint, or webhook configured inside
              CTRL belongs strictly to the signed-in owner account. Companion
              pairing links are single-owner and protected by a 6-digit PIN and
              lock controls that freeze or revoke access immediately at the
              device owner&apos;s discretion.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigatePublicView('home')}
                className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
              >
                Back to Overview &amp; Sign In
              </button>
            </div>
          </article>
        )}

        {publicView === 'privacy' && (
          <article className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 max-w-4xl mx-auto space-y-5">
            <div className="flex items-center gap-3">
              <FileText className="h-6 w-6 text-[#00E5FF]" aria-hidden="true" />
              <h1 className="text-2xl font-semibold text-white">Privacy Policy</h1>
            </div>
            <p className="text-xs text-slate-400">Effective Date: December 16, 2026</p>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">1. Data We Process</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                When you choose to sign in with Google via Firebase Authentication,
                CTRL receives your basic profile identifier, display name, and email
                address solely to authenticate your workspace and keep your data
                isolated from other accounts. Local workspace sessions store tasks,
                notes, and preferences in your browser&apos;s localStorage.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">2. Device &amp; Vault Security</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Sensitive vault entries created in the Security Hub are encrypted
                client-side in your browser using AES-256-GCM before storage. Device
                pairing requires explicit user consent and a 6-digit verification PIN
                and can be locked or removed at any time.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">3. No Third-Party Ad Tracking</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                CTRL does not sell personal information, serve third-party ad trackers,
                or require external executable downloads.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">4. Contact &amp; Data Deletion</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                To request account data removal or report privacy questions, email{' '}
                <a href="mailto:qzohaib489@gmail.com" className="text-[#00E5FF] hover:underline">
                  qzohaib489@gmail.com
                </a>
                .
              </p>
            </section>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigatePublicView('home')}
                className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
              >
                Back to Overview &amp; Sign In
              </button>
            </div>
          </article>
        )}

        {publicView === 'terms' && (
          <article className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 max-w-4xl mx-auto space-y-5">
            <div className="flex items-center gap-3">
              <Scale className="h-6 w-6 text-[#7B61FF]" aria-hidden="true" />
              <h1 className="text-2xl font-semibold text-white">Terms of Service</h1>
            </div>
            <p className="text-xs text-slate-400">Effective Date: December 16, 2026</p>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">1. Authorized Use Only</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                CTRL may only be used on devices, servers, MQTT brokers, and
                webhooks that you own or have explicit written authorization to
                administer. Unauthorized monitoring, phishing, or credential misuse
                is strictly prohibited and results in immediate account suspension.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">2. Service Availability</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                CTRL is provided as a web application workspace. You may export a JSON
                backup of your workspace state at any time from Monitoring &amp; Data.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white">3. Publisher Contact</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Operated by Zohaib Qureshi · Contact:{' '}
                <a href="mailto:qzohaib489@gmail.com" className="text-[#00E5FF] hover:underline">
                  qzohaib489@gmail.com
                </a>
                .
              </p>
            </section>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigatePublicView('home')}
                className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
              >
                Back to Overview &amp; Sign In
              </button>
            </div>
          </article>
        )}
      </main>

      {/* Transparent Legal & Publisher Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#050B14]/85 px-4 sm:px-6 py-5 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3">
          <p>
            &copy; {new Date().getFullYear()} CTRL Platform &middot; Contact:{' '}
            <a
              href="mailto:qzohaib489@gmail.com"
              className="text-slate-200 hover:text-[#00E5FF]"
            >
              qzohaib489@gmail.com
            </a>
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigatePublicView('about')}
              className="hover:text-[#00E5FF] cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => navigatePublicView('privacy')}
              className="hover:text-[#00E5FF] cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => navigatePublicView('terms')}
              className="hover:text-[#00E5FF] cursor-pointer"
            >
              Terms of Service
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

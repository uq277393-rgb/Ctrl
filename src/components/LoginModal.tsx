import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ShieldCheck,
  Copy,
  Check,
  AlertTriangle,
  RefreshCw,
  Terminal,
  Workflow,
  Lock,
  Smartphone,
  FileText,
  Scale,
  Info,
  Mail,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
  X,
  User,
  Radio,
  Laptop,
  KeyRound,
  Layers,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import { ConsentCheckbox } from './ConsentCheckbox';
import { GUIDE_PAGES, GUIDE_PAGE_LIST, type GuidePageData } from '../data/guidePages';
import {
  readSavedAccounts,
  removeSavedAccount,
  type SavedDeviceAccount,
} from '../utils/savedAccounts';

export type PublicPageView =
  | 'home'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'iot-control'
  | 'automation-webhooks'
  | 'remote-device-control'
  | 'save-accounts-safely'
  | 'web-ssh-server-monitoring'
  | 'projects-ctrl-mind';
type AuthTabMode = 'signin' | 'signup' | 'local';

interface LoginModalProps {
  onLogin: (name: string) => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (
    displayName: string,
    email: string,
    password: string
  ) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onGoogleLogin: (loginHint?: string) => Promise<void>;
  onGoogleRedirectLogin: () => Promise<void>;
  externalGoogleError?: string;
}

function detectInitialPublicView(): PublicPageView {
  if (typeof window === 'undefined') return 'home';
  const p = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (p === '/privacy') return 'privacy';
  if (p === '/terms') return 'terms';
  if (p === '/about') return 'about';
  if (p === '/iot-control') return 'iot-control';
  if (p === '/automation-webhooks') return 'automation-webhooks';
  if (p === '/remote-device-control') return 'remote-device-control';
  if (p === '/save-accounts-safely') return 'save-accounts-safely';
  if (p === '/web-ssh-server-monitoring') return 'web-ssh-server-monitoring';
  if (p === '/projects-ctrl-mind') return 'projects-ctrl-mind';
  return 'home';
}

const PUBLIC_SEO_MAP: Record<Exclude<PublicPageView, GuidePageData['id']>, { path: string; title: string; description: string }> = {
  home: {
    path: '/',
    title: 'CTRL - Unified Workspace & Command Center | Projects, Accounts, Automation in One Place',
    description:
      'Tired of juggling separate apps? CTRL solves project tracking, safe account & 2FA storage, laptop/mobile control, automation, and monitoring in one app.',
  },
  about: {
    path: '/about',
    title: 'About Ctrl - Control Panel & Platform Overview',
    description:
      'Explore how CTRL solves scattered workflows by uniting encrypted account storage, device control, IoT, Web-SSH, and automation in one browser app.',
  },
  privacy: {
    path: '/privacy',
    title: 'Privacy Policy | Ctrl - Control Panel',
    description:
      'Concerned about account and device privacy? Learn how CTRL isolates data per user with AES-256-GCM vault encryption and PIN-verified device consent.',
  },
  terms: {
    path: '/terms',
    title: 'Terms of Service | Ctrl - Control Panel',
    description:
      'Read CTRL Terms of Service covering owner-authorized device control, server operations, encrypted backups, and safe multi-account workspace usage.',
  },
};

function syncDocumentSeo(view: PublicPageView) {
  if (typeof document === 'undefined') return;
  const isGuide = view in GUIDE_PAGES;
  const meta = isGuide
    ? GUIDE_PAGES[view as GuidePageData['id']]
    : PUBLIC_SEO_MAP[view as Exclude<PublicPageView, GuidePageData['id']>];
  const canonicalUrl = `https://ctrl.uq277393.workers.dev${meta.path}`;
  document.title = meta.title;

  const setMeta = (selector: string, attr: string, value: string, createAttrs?: Record<string, string>) => {
    let el = document.querySelector(selector);
    if (!el && createAttrs) {
      el = document.createElement(selector.startsWith('link') ? 'link' : 'meta');
      Object.entries(createAttrs).forEach(([k, v]) => el!.setAttribute(k, v));
      document.head.appendChild(el);
    }
    if (el) el.setAttribute(attr, value);
  };

  setMeta('meta[name="robots"]', 'content', 'index, follow', {
    name: 'robots',
  });
  setMeta('meta[name="description"]', 'content', meta.description, { name: 'description' });
  setMeta('link[rel="canonical"]', 'href', canonicalUrl, { rel: 'canonical' });
  setMeta('meta[property="og:title"]', 'content', meta.title, { property: 'og:title' });
  setMeta('meta[property="og:description"]', 'content', meta.description, { property: 'og:description' });
  setMeta('meta[property="og:url"]', 'content', canonicalUrl, { property: 'og:url' });
  setMeta('meta[name="twitter:title"]', 'content', meta.title, { name: 'twitter:title' });
  setMeta('meta[name="twitter:description"]', 'content', meta.description, { name: 'twitter:description' });

  const ldHeading = isGuide
    ? (meta as GuidePageData).heading
    : view === 'home'
      ? 'CTRL - Unified Workspace & Command Center'
      : meta.title;
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement:
      view === 'home'
        ? [{ '@type': 'ListItem', position: 1, name: 'Home', item: 'https://ctrl.uq277393.workers.dev/' }]
        : [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://ctrl.uq277393.workers.dev/' },
            { '@type': 'ListItem', position: 2, name: ldHeading, item: canonicalUrl },
          ],
  };
  const schemaPayload =
    view === 'home'
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebApplication',
              name: 'CTRL',
              url: canonicalUrl,
              applicationCategory: 'DeveloperApplication',
              operatingSystem: 'Web',
              description: meta.description,
            },
            {
              '@type': 'FAQPage',
              mainEntity: [
                {
                  '@type': 'Question',
                  name: 'What is CTRL?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'CTRL is a unified browser-based SaaS workspace and command center. Once you sign in, you get a personal dashboard combining Projects, Accounts & Email, Mobile & Systems, Automation, Security, Monitoring, and CTRL Mind in one place.',
                  },
                },
                {
                  '@type': 'Question',
                  name: 'Is CTRL free?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Yes, CTRL is free to sign up and use directly in any modern desktop or mobile web browser with no external software installers required.',
                  },
                },
                {
                  '@type': 'Question',
                  name: 'How to create account in CTRL?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'In the sign-in panel on the CTRL landing page, select Create Account, enter your display name, email address, and password, tick both permission and agreement checkboxes, and click Create Account—or sign in instantly with Google.',
                  },
                },
              ],
            },
            breadcrumb,
          ],
        }
      : {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': isGuide ? 'TechArticle' : 'WebPage',
              headline: ldHeading,
              name: meta.title,
              description: meta.description,
              url: canonicalUrl,
              mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
            },
            breadcrumb,
          ],
        };

  let ldScript = document.querySelector('script[type="application/ld+json"]');
  if (!ldScript) {
    ldScript = document.createElement('script');
    ldScript.setAttribute('type', 'application/ld+json');
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(schemaPayload);
}

export const LoginModal: React.FC<LoginModalProps> = ({
  onLogin,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onGoogleLogin,
  onGoogleRedirectLogin,
  externalGoogleError,
}) => {
  const [authTab, setAuthTab] = useState<AuthTabMode>('signin');
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>(() =>
    readSavedAccounts()
  );
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [emailAuthDisabled, setEmailAuthDisabled] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(false);
  const [agreementChecked, setAgreementChecked] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [publicView, setPublicView] = useState<PublicPageView>(detectInitialPublicView);
  const inputRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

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
    syncDocumentSeo(publicView);
  }, [publicView]);

  useEffect(() => {
    const onPop = () => {
      setPublicView(detectInitialPublicView());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const classifyEmailAuthError = (err: unknown) => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const rawMessage = err instanceof Error ? err.message : String(err || '');
    const combined = `${code} ${rawMessage}`;
    setEmailAuthDisabled(false);

    if (combined.includes('auth/operation-not-allowed')) {
      setEmailAuthDisabled(true);
      setFormError(
        `Email/Password sign-in is not enabled yet in Firebase project "${FIREBASE_PROJECT_ID}". Enable it once in Firebase Console (Authentication → Sign-in method → Email/Password).`
      );
      return;
    }
    if (
      combined.includes('auth/invalid-credential') ||
      combined.includes('auth/wrong-password') ||
      combined.includes('auth/user-not-found')
    ) {
      setFormError(
        'Incorrect email or password. Double-check your details or switch to "Create Account".'
      );
      return;
    }
    if (combined.includes('auth/email-already-in-use')) {
      setFormError(
        'An account with this email already exists. Switch to "Existing Account" to sign in.'
      );
      return;
    }
    if (combined.includes('auth/weak-password')) {
      setFormError('Password is too weak. Use at least 6 characters.');
      return;
    }
    if (combined.includes('auth/invalid-email')) {
      setFormError('Please enter a valid Gmail or email address.');
      return;
    }
    if (combined.includes('auth/too-many-requests')) {
      setFormError(
        'Too many attempts. Wait a minute and try again, or reset your password.'
      );
      return;
    }
    if (combined.includes('auth/network-request-failed')) {
      setFormError(
        'Network error reaching Firebase Auth. Check your internet connection and try again.'
      );
      return;
    }
    setFormError(rawMessage || 'Could not complete sign-in. Please try again.');
  };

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
        'Popup was blocked by browser. Use the Redirect Sign-In button below or sign in with Email & Password.'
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
        'Google sign-in could not complete. Try Redirect Sign-In or Email & Password below.'
    );
  };

  useEffect(() => {
    if (externalGoogleError) {
      classifyGoogleError(externalGoogleError);
    }
  }, [externalGoogleError]);

  const clearFeedback = () => {
    setFormError('');
    setAuthSuccessMsg('');
    setEmailAuthDisabled(false);
    setGoogleError('');
    setUnauthorizedHost(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConsentsAccepted()) return;
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setFormError('Please enter your display name to continue.');
      inputRef.current?.focus();
      return;
    }
    clearFeedback();
    onLogin(trimmed);
  };

  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConsentsAccepted()) return;
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Please enter a valid Gmail or email address.');
      emailRef.current?.focus();
      return;
    }
    if (!passwordInput) {
      setFormError('Please enter your password.');
      passwordRef.current?.focus();
      return;
    }
    clearFeedback();
    setEmailBusy(true);
    try {
      await onEmailSignIn(cleanEmail, passwordInput);
    } catch (err) {
      classifyEmailAuthError(err);
    } finally {
      setEmailBusy(false);
    }
  };

  const handleEmailSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureConsentsAccepted()) return;
    const cleanName = nameInput.trim();
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanName) {
      setFormError('Please enter your display name for the new account.');
      inputRef.current?.focus();
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Please enter a valid Gmail or email address.');
      emailRef.current?.focus();
      return;
    }
    if (passwordInput.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      passwordRef.current?.focus();
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setFormError('Passwords do not match. Please re-enter carefully.');
      return;
    }
    clearFeedback();
    setEmailBusy(true);
    try {
      await onEmailSignUp(cleanName, cleanEmail, passwordInput);
    } catch (err) {
      classifyEmailAuthError(err);
    } finally {
      setEmailBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Enter your Gmail / email above first, then tap Forgot Password.');
      emailRef.current?.focus();
      return;
    }
    clearFeedback();
    setResetBusy(true);
    try {
      await onPasswordReset(cleanEmail);
      setAuthSuccessMsg(
        `Password reset link sent to ${cleanEmail}. Check your inbox (and spam folder).`
      );
    } catch (err) {
      classifyEmailAuthError(err);
    } finally {
      setResetBusy(false);
    }
  };

  const handleGoogle = async (loginHint?: string) => {
    if (!ensureConsentsAccepted()) return;
    clearFeedback();
    setGoogleBusy(true);
    try {
      await onGoogleLogin(loginHint);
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
    clearFeedback();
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

  const handlePickSavedAccount = (acct: SavedDeviceAccount) => {
    clearFeedback();
    if (acct.providerId === 'google.com') {
      if (!ensureConsentsAccepted()) {
        setEmailInput(acct.email || '');
        return;
      }
      void handleGoogle(acct.email || undefined);
      return;
    }
    if (acct.providerId === 'password') {
      setAuthTab('signin');
      setEmailInput(acct.email || '');
      setPasswordInput('');
      window.setTimeout(() => passwordRef.current?.focus(), 60);
      return;
    }
    setAuthTab('local');
    setNameInput(acct.displayName || '');
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleRemoveSavedAccount = (key: string) => {
    setSavedAccounts(removeSavedAccount(key));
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
          <>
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
                      CTRL - Unified Workspace &amp; Command Center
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

            {/* Right Column: Transparent Multi-Account Sign-In Card */}
            <section
              aria-labelledby="ctrl-signin-card-title"
              className="lg:col-span-5 ctrl-glass rounded-2xl border border-white/12 p-5 sm:p-6 space-y-4"
            >
              <div>
                <h2
                  id="ctrl-signin-card-title"
                  className="text-xl font-semibold tracking-tight text-white"
                >
                  Open Your Workspace
                </h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Sign in to an existing account with email &amp; password, create
                  a new account, or use Google Sign-In. Multiple accounts are
                  supported on this device.
                </p>
              </div>

              {/* Saved Accounts on This Device Quick-Switcher (no passwords stored) */}
              {savedAccounts.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#050B14]/70 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">
                      Accounts on this device ({savedAccounts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setAuthTab('signup');
                        setEmailInput('');
                        setPasswordInput('');
                        setConfirmPasswordInput('');
                        setNameInput('');
                      }}
                      className="text-[11px] font-medium text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      + Add account
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                    {savedAccounts.map((acct) => (
                      <div
                        key={acct.key}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#07101F]/90 px-2.5 py-2 hover:border-[#00E5FF]/40 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handlePickSavedAccount(acct)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {acct.avatarUrl ? (
                            <img
                              src={acct.avatarUrl}
                              alt=""
                              className="h-7 w-7 rounded-lg object-cover shrink-0 border border-white/10"
                            />
                          ) : (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/25 text-[#00E5FF]">
                              <User className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-white truncate">
                              {acct.displayName}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {acct.email || 'Local workspace'} ·{' '}
                              {acct.providerId === 'google.com'
                                ? 'Google'
                                : acct.providerId === 'password'
                                  ? 'Email'
                                  : 'Local'}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${acct.displayName} from this device`}
                          onClick={() => handleRemoveSavedAccount(acct.key)}
                          className="p-1 text-slate-500 hover:text-rose-300 cursor-pointer shrink-0"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Dual Required Consent Checkboxes */}
              <div className="space-y-2">
                <ConsentCheckbox
                  id="login-permission-check"
                  checked={permissionChecked}
                  onChange={(next) => {
                    setPermissionChecked(next);
                    if (consentError) setConsentError('');
                  }}
                  title="User Permission (Required):"
                  description={
                    <>
                      I confirm I will only connect devices, servers, and services
                      that I personally own or have explicit authorization to manage.
                    </>
                  }
                />

                <ConsentCheckbox
                  id="login-agreement-check"
                  checked={agreementChecked}
                  onChange={(next) => {
                    setAgreementChecked(next);
                    if (consentError) setConsentError('');
                  }}
                  title="User Agreement (Required):"
                  description={
                    <>
                      I have read and agree to the{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigatePublicView('terms');
                        }}
                        className="text-[#00E5FF] hover:underline cursor-pointer"
                      >
                        Terms of Service
                      </button>{' '}
                      and{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigatePublicView('privacy');
                        }}
                        className="text-[#00E5FF] hover:underline cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      .
                    </>
                  }
                />

                {consentError && (
                  <p className="text-[11px] text-rose-300 pt-0.5" role="alert">
                    {consentError}
                  </p>
                )}
              </div>

              {/* Auth Mode Tabs: Existing Account | Create Account | Local */}
              <div
                role="tablist"
                aria-label="Account sign-in options"
                className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#050B14]/80 border border-white/10 p-1"
              >
                {(
                  [
                    { id: 'signin', label: 'Sign In', icon: LogIn },
                    { id: 'signup', label: 'Create', icon: UserPlus },
                    { id: 'local', label: 'Local', icon: User },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = authTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setAuthTab(tab.id);
                        clearFeedback();
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/40 text-[#00E5FF]'
                          : 'border border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: Existing Account Login (Email + Password) */}
              {authTab === 'signin' && (
                <form onSubmit={handleEmailSignInSubmit} className="space-y-3">
                  <div>
                    <label
                      htmlFor="ctrl-signin-email"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Gmail / Email Address
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        ref={emailRef}
                        id="ctrl-signin-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder="you@gmail.com"
                        autoComplete="email"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="ctrl-signin-password"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        disabled={resetBusy}
                        onClick={() => void handleForgotPassword()}
                        className="text-[11px] text-[#00E5FF] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {resetBusy ? 'Sending...' : 'Forgot password?'}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        ref={passwordRef}
                        id="ctrl-signin-password"
                        type={showPassword ? 'text' : 'password'}
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder="Enter your CTRL password"
                        autoComplete="current-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 pl-10 pr-10 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={emailBusy || !permissionChecked || !agreementChecked}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>{emailBusy ? 'Signing in...' : 'Sign In to Existing Account'}</span>
                  </button>
                </form>
              )}

              {/* Tab 2: Create New Account (Multiple Accounts on Same Device) */}
              {authTab === 'signup' && (
                <form onSubmit={handleEmailSignUpSubmit} className="space-y-3">
                  <div>
                    <label
                      htmlFor="ctrl-signup-name"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Display Name
                    </label>
                    <input
                      ref={inputRef}
                      id="ctrl-signup-name"
                      type="text"
                      value={nameInput}
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="Your name (e.g. Ali)"
                      autoComplete="name"
                      className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ctrl-signup-email"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Gmail / Email Address
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        ref={emailRef}
                        id="ctrl-signup-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder="you@gmail.com"
                        autoComplete="email"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="ctrl-signup-password"
                        className="block text-xs font-medium text-slate-300 mb-1"
                      >
                        New Password
                      </label>
                      <input
                        ref={passwordRef}
                        id="ctrl-signup-password"
                        type={showPassword ? 'text' : 'password'}
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder="Min 6 chars"
                        autoComplete="new-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ctrl-signup-confirm"
                        className="block text-xs font-medium text-slate-300 mb-1"
                      >
                        Confirm Password
                      </label>
                      <input
                        id="ctrl-signup-confirm"
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPasswordInput}
                        onChange={(e) => {
                          setConfirmPasswordInput(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder="Repeat password"
                        autoComplete="new-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{showPassword ? 'Hide passwords' : 'Show passwords'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={emailBusy || !permissionChecked || !agreementChecked}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>{emailBusy ? 'Creating account...' : 'Create New CTRL Account'}</span>
                  </button>
                </form>
              )}

              {/* Tab 3: Local Workspace Session */}
              {authTab === 'local' && (
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div>
                    <label
                      htmlFor="ctrl-username-input"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Display Name (device-local, no password)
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
                      className="w-full rounded-xl bg-[#07101F] border border-white/12 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!permissionChecked || !agreementChecked}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer whitespace-nowrap"
                  >
                    <span>Open Local Workspace</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              )}

              {authSuccessMsg && (
                <p
                  className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200 leading-relaxed"
                  role="status"
                >
                  {authSuccessMsg}
                </p>
              )}

              {formError && (
                <div
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-2 leading-relaxed"
                  role="alert"
                >
                  <p>{formError}</p>
                  {emailAuthDisabled && (
                    <p className="text-[11px] text-[#00E5FF]">
                      Admin note: Enable Email/Password provider inside Firebase project{' '}
                      <span className="font-mono">{FIREBASE_PROJECT_ID}</span> or sign in with Google below.
                    </p>
                  )}
                </div>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 shrink-0 text-[11px] text-slate-500">
                  or continue with Google
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleGoogle()}
                  disabled={googleBusy || !permissionChecked || !agreementChecked}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4 text-[#050B14]" aria-hidden="true" />
                  <span>{googleBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleGoogleRedirect()}
                  disabled={googleBusy || !permissionChecked || !agreementChecked}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#07101F] px-4 py-2 text-xs font-medium text-slate-300 hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:opacity-45 transition-colors cursor-pointer"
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
                </div>
              )}

              <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-white/8">
                Passwords are handled directly by Firebase Authentication and are
                never saved in this browser. Read our{' '}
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
              </p>
            </section>
          </div>
          <div className="mt-10 space-y-8">
            <section
              aria-labelledby="ctrl-features-heading"
              className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-2">
                <h2
                  id="ctrl-features-heading"
                  className="text-xl sm:text-2xl font-semibold tracking-tight text-white"
                >
                  Everything Inside Your Personal CTRL Command Center
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  CTRL is an all-in-one SaaS workspace designed so individuals, builders, and technical teams can manage daily operations from one unified dashboard. After creating an account, you unlock a private personal command center where Projects, Accounts &amp; Email, Mobile &amp; Systems, Automation, Security, Monitoring, and CTRL Mind work together seamlessly in real time without switching across disconnected browser tools, spreadsheets, or scattered utilities.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-[#00E5FF]">Projects</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Organize product roadmaps, engineering milestones, daily deliverables, and Markdown documentation in one structured workspace. Track priorities, update task statuses in real time, attach notes, and review overall project progress quickly across desktop and mobile screens.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-[#00E5FF]">Accounts &amp; Email</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Sign in with Gmail or email and password, switch between multiple saved accounts on a single device, and edit your display name, profile photo, password, or verified email anytime from the Account Info menu with isolated per-account storage.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-emerald-400">Mobile &amp; Systems</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Automatically adapt between desktop mode and mobile mode, pair your own laptop and smartphone using explicit confirmation popups and a time-limited 6-digit PIN, or administer authorized Linux servers through the interactive Web-SSH console with instant lock and disconnect controls.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-[#B4A6FF]">Automation</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Build reliable event-driven webhook workflows, configure HTTPS API requests with custom headers and structured JSON payloads, schedule recurring jobs, probe service endpoints, and trigger IoT MQTT topic commands directly from your browser without managing external cron servers.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-amber-300">Security</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Safeguard sensitive credentials inside a browser-local AES-256-GCM encrypted vault, generate TOTP two-factor authentication codes, and enforce an App Security PIN lock screen whenever you or anyone else re-opens your CTRL session on desktop or mobile.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-[#00E5FF]">Monitoring</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Inspect live webhook run logs, HTTPS endpoint health checks, MQTT IoT telemetry feeds, and paired device activity history in real time, and export a complete JSON backup archive of your personal workspace configuration whenever you need one.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                <h2 className="text-sm font-semibold text-[#B4A6FF]">CTRL Mind</h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  CTRL Mind acts as your structured thinking and planning layer inside the command center. Capture ideas, connect operational context across active projects, remote systems, and scheduled automations, and keep workspace notes and priorities aligned so every decision turns into clear execution from one place.
                </p>
              </div>
            </section>

            <section
              aria-labelledby="ctrl-faq-heading"
              className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 space-y-4"
            >
              <h2
                id="ctrl-faq-heading"
                className="text-xl font-semibold tracking-tight text-white"
              >
                Frequently Asked Questions
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">What is CTRL?</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    CTRL is a unified browser-based SaaS workspace and command center built for makers, engineers, and modern teams. Once you sign in, you get a personal dashboard combining Projects, Accounts &amp; Email, Mobile &amp; Systems, Automation, Security, Monitoring, and CTRL Mind in one place without installing extra desktop software or maintaining separate tools.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">Is CTRL free?</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Yes, CTRL is free to sign up and use directly in any modern desktop or mobile web browser with no external software installers required, fast workspace switching, built-in client-side vault encryption, and full ownership over your personal workspace data and JSON backups.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">How to create account in CTRL?</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    In the sign-in panel above, select Create Account, enter your display name, Gmail or email address, and a strong password, tick both User Permission and User Agreement checkboxes, and click Create Account—or sign in instantly with official Google Sign-In in seconds.
                  </p>
                </div>
              </div>
            </section>
            <section
              aria-labelledby="ctrl-guides-heading"
              className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 space-y-4"
            >
              <div className="space-y-1">
                <h2
                  id="ctrl-guides-heading"
                  className="text-xl font-semibold tracking-tight text-white"
                >
                  Explore CTRL Tools &amp; Solution Guides
                </h2>
                <p className="text-xs text-slate-400">
                  Dedicated guides for device pairing, saving accounts safely, IoT telemetry, automation webhooks, Web-SSH monitoring, and CTRL Mind.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {GUIDE_PAGE_LIST.map((guide) => (
                  <button
                    key={guide.id}
                    type="button"
                    onClick={() => navigatePublicView(guide.id)}
                    className="rounded-xl border border-white/10 bg-[#07101F] hover:border-[#00E5FF]/45 p-4 text-left space-y-1.5 transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[#00E5FF] block">
                      {guide.navLabel} &rarr;
                    </span>
                    <span className="text-xs text-slate-300 leading-relaxed block">
                      {guide.shortDesc}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
          </>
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
        {publicView in GUIDE_PAGES && (() => {
          const guide = GUIDE_PAGES[publicView as GuidePageData['id']];
          const IconComp =
            guide.id === 'iot-control'
              ? Radio
              : guide.id === 'automation-webhooks'
                ? Workflow
                : guide.id === 'save-accounts-safely'
                  ? KeyRound
                  : guide.id === 'web-ssh-server-monitoring'
                    ? Terminal
                    : guide.id === 'projects-ctrl-mind'
                      ? Layers
                      : Laptop;
          const iconColor =
            guide.accent === 'cyan'
              ? 'text-[#00E5FF]'
              : guide.accent === 'violet'
                ? 'text-[#7B61FF]'
                : guide.accent === 'amber'
                  ? 'text-amber-300'
                  : 'text-emerald-400';
          const badgeClasses =
            guide.accent === 'cyan'
              ? 'bg-[#00E5FF]/15 border-[#00E5FF]/35 text-[#00E5FF]'
              : guide.accent === 'violet'
                ? 'bg-[#7B61FF]/15 border-[#7B61FF]/35 text-[#B4A6FF]'
                : guide.accent === 'amber'
                  ? 'bg-amber-400/15 border-amber-400/35 text-amber-300'
                  : 'bg-emerald-400/15 border-emerald-400/35 text-emerald-300';
          return (
            <article className="ctrl-glass rounded-2xl border border-white/10 p-6 sm:p-8 max-w-4xl mx-auto space-y-5">
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => navigatePublicView('home')}
                  className="text-[#00E5FF] hover:underline cursor-pointer"
                >
                  Home
                </button>
                <span aria-hidden="true">/</span>
                <span className="text-slate-300 truncate">{guide.navLabel}</span>
              </nav>
              <div className="space-y-3">
                <span
                  className={`inline-block rounded-md border px-2.5 py-0.5 text-[11px] font-mono ${badgeClasses}`}
                >
                  {guide.badge}
                </span>
                <div className="flex items-center gap-3">
                  <IconComp className={`h-6 w-6 shrink-0 ${iconColor}`} aria-hidden="true" />
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                    {guide.heading}
                  </h1>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{guide.intro}</p>

              {guide.sections.map((section) => (
                <section key={section.heading} className="space-y-2.5 pt-1">
                  <h2 className="text-base font-semibold text-white">{section.heading}</h2>
                  {section.paragraphs?.map((para, idx) => (
                    <p key={idx} className="text-sm text-slate-300 leading-relaxed">
                      {para}
                    </p>
                  ))}
                  {section.bullets && (
                    <ul className="space-y-2.5 pl-1">
                      {section.bullets.map((item) => (
                        <li
                          key={item.label}
                          className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 text-sm text-slate-300 leading-relaxed"
                        >
                          <strong className="text-white font-semibold">{item.label}: </strong>
                          {item.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setAuthTab('signup');
                      navigatePublicView('home');
                    }}
                    className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
                  >
                    Create Free Account
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePublicView('home')}
                    className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Back to Overview &amp; Sign In
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {GUIDE_PAGE_LIST.filter((g) => g.id !== guide.id).map((other) => (
                    <button
                      key={other.id}
                      type="button"
                      onClick={() => navigatePublicView(other.id)}
                      className="text-slate-300 hover:text-[#00E5FF] transition-colors cursor-pointer"
                    >
                      {other.navLabel} &rarr;
                    </button>
                  ))}
                </div>
              </div>
            </article>
          );
        })()}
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
            {GUIDE_PAGE_LIST.map((guide) => (
              <button
                key={guide.id}
                type="button"
                onClick={() => navigatePublicView(guide.id)}
                className={`hover:text-[#00E5FF] cursor-pointer ${
                  publicView === guide.id ? 'text-[#00E5FF]' : ''
                }`}
              >
                {guide.navLabel}
              </button>
            ))}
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

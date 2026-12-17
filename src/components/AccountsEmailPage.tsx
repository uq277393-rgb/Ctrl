import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  UserCheck,
  Mail,
  Plus,
  Search,
  Copy,
  Check,
  Eye,
  EyeOff,
  ExternalLink,
  Trash2,
  Send,
  Bookmark,
  X,
  ShieldCheck,
  KeyRound,
  Inbox,
  Reply,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, readApiJson } from '../utils/api';
import { EMAIL_TEMPLATES } from '../utils/ctrlEngine';
import {
  generateRandomBase32Secret,
  generateTotpCode,
  parseTotpInput,
} from '../utils/totp';
import type {
  AccountRecord,
  AccountCategory,
  EmailRecord,
  EmailFolder,
  InAppViewerTarget,
  CtrlMailMessage,
  CtrlMailDirectoryEntry,
} from '../types';

interface AccountsEmailPageProps {
  operatorName: string;
  sessionKey: string;
  getUserToken: () => Promise<string | null>;
  accounts: AccountRecord[];
  emails: EmailRecord[];
  mailRefreshNonce?: number;
  draftSeed?: { to: string; subject: string } | null;
  onClearDraftSeed?: () => void;
  onAddAccount: (data: Omit<AccountRecord, 'id' | 'createdAt'>) => void;
  onToggleAccount2FA: (id: string) => void;
  onUpdateAccountTotp?: (id: string, totpSecret: string) => void;
  onDeleteAccount: (id: string) => void;
  onSaveEmail: (
    to: string,
    subject: string,
    body: string,
    folder: EmailFolder
  ) => void;
  onDeleteEmail: (id: string) => void;
  onOpenInApp?: (target: InAppViewerTarget) => void;
}

const ACCOUNT_CATEGORIES: AccountCategory[] = [
  'Work',
  'Personal',
  'Cloud',
  'Dev',
  'Social',
];

interface TotpState {
  code: string;
  remainingSec: number;
  periodSec: number;
}

export const AccountsEmailPage: React.FC<AccountsEmailPageProps> = ({
  operatorName,
  sessionKey,
  getUserToken,
  accounts,
  emails,
  mailRefreshNonce = 0,
  draftSeed,
  onClearDraftSeed,
  onAddAccount,
  onToggleAccount2FA,
  onUpdateAccountTotp,
  onDeleteAccount,
  onSaveEmail,
  onDeleteEmail,
  onOpenInApp,
}) => {
  const [activeTab, setActiveTab] = useState<'accounts' | 'email'>('accounts');

  // Accounts state
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [service, setService] = useState('');
  const [category, setCategory] = useState<AccountCategory>('Work');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [totpInput, setTotpInput] = useState('');
  const [loginUrl, setLoginUrl] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [notes, setNotes] = useState('');
  const [accError, setAccError] = useState('');
  const [accSearch, setAccSearch] = useState('');
  const [accCatFilter, setAccCatFilter] = useState<'All' | AccountCategory>(
    'All'
  );
  const [revealedSecrets, setRevealedSecrets] = useState<
    Record<string, boolean>
  >({});
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Inline TOTP editor for existing accounts
  const [editingTotpId, setEditingTotpId] = useState<string | null>(null);
  const [editingTotpValue, setEditingTotpValue] = useState('');
  const [editingTotpError, setEditingTotpError] = useState('');
  const [totpCodes, setTotpCodes] = useState<Record<string, TotpState>>({});

  // Email Composer & Native CTRL Mail Engine state
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailFeedback, setEmailFeedback] = useState('');
  const [sendingMail, setSendingMail] = useState(false);

  // Mail Viewer folders: Live Inbox + Sent + Drafts/Follow-ups
  const [mailView, setMailView] = useState<
    'Inbox' | 'Sent' | 'Draft' | 'Follow-Up'
  >('Inbox');
  const [myMailAddress, setMyMailAddress] = useState('');
  const [myCtrlAlias, setMyCtrlAlias] = useState('');
  const [serverInbox, setServerInbox] = useState<CtrlMailMessage[]>([]);
  const [serverSent, setServerSent] = useState<CtrlMailMessage[]>([]);
  const [mailDirectory, setMailDirectory] = useState<CtrlMailDirectoryEntry[]>(
    []
  );
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [expandedMailId, setExpandedMailId] = useState<string | null>(null);

  useEffect(() => {
    if (draftSeed) {
      setActiveTab('email');
      setEmailTo(draftSeed.to);
      setEmailSubject(draftSeed.subject);
      setEmailBody(
        `Hi,\n\n[Write your message here]\n\nBest regards,\n${operatorName}`
      );
      onClearDraftSeed?.();
    }
  }, [draftSeed, operatorName, onClearDraftSeed]);

  // Live 1-second Web Crypto TOTP ticker
  const totpAccounts = useMemo(
    () => accounts.filter((a) => Boolean(a.totpSecret)),
    [accounts]
  );

  useEffect(() => {
    if (totpAccounts.length === 0) {
      setTotpCodes({});
      return;
    }

    let active = true;
    const refreshCodes = async () => {
      const now = Date.now();
      const entries = await Promise.all(
        totpAccounts.map(async (acc) => {
          const result = acc.totpSecret
            ? await generateTotpCode(acc.totpSecret, now)
            : null;
          return [acc.id, result] as const;
        })
      );
      if (!active) return;
      const next: Record<string, TotpState> = {};
      for (const [id, val] of entries) {
        if (val) next[id] = val;
      }
      setTotpCodes(next);
    };

    void refreshCodes();
    const interval = window.setInterval(() => {
      void refreshCodes();
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [totpAccounts]);

  const buildCallerHeaders = useCallback(async () => {
    const token = await getUserToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-CTRL-Session': sessionKey,
      'X-CTRL-Name': operatorName || 'Operator',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [getUserToken, sessionKey, operatorName]);

  const loadMailBox = useCallback(async () => {
    setLoadingInbox(true);
    try {
      const headers = await buildCallerHeaders();
      const res = await apiFetch('/api/mail/inbox', { headers });
      if (!res.ok) return;
      const data = await readApiJson<{
        myAddress?: string;
        ctrlAlias?: string;
        inbox?: CtrlMailMessage[];
        sent?: CtrlMailMessage[];
        directory?: CtrlMailDirectoryEntry[];
      }>(res);
      if (data.ok) {
        setMyMailAddress(data.myAddress || '');
        setMyCtrlAlias(data.ctrlAlias || '');
        setServerInbox(Array.isArray(data.inbox) ? data.inbox : []);
        setServerSent(Array.isArray(data.sent) ? data.sent : []);
        setMailDirectory(Array.isArray(data.directory) ? data.directory : []);
      }
    } catch {
      // Offline fallback remains clean
    } finally {
      setLoadingInbox(false);
    }
  }, [buildCallerHeaders]);

  useEffect(() => {
    void loadMailBox();
  }, [loadMailBox, mailRefreshNonce]);

  const unreadCount = useMemo(
    () => serverInbox.filter((m) => !m.read).length,
    [serverInbox]
  );

  const filteredAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      const matchesCat =
        accCatFilter === 'All' || a.category === accCatFilter;
      const matchesQ =
        !q ||
        a.service.toLowerCase().includes(q) ||
        a.identifier.toLowerCase().includes(q) ||
        a.notes.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [accounts, accSearch, accCatFilter]);

  const filteredArchiveEmails = useMemo(() => {
    if (mailView === 'Draft' || mailView === 'Follow-Up') {
      return emails.filter((em) => em.folder === mailView);
    }
    return [];
  }, [emails, mailView]);

  const handleAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!service.trim() || !identifier.trim()) {
      setAccError('Enter both a platform/service name and username or email.');
      return;
    }

    let parsedTotpSecret = '';
    if (totpInput.trim()) {
      const parsed = parseTotpInput(totpInput);
      if (!parsed.valid) {
        setAccError(
          'Enter a valid Base32 2FA secret (at least 16 characters) or otpauth:// URI.'
        );
        return;
      }
      parsedTotpSecret = parsed.secret;
    }

    onAddAccount({
      service: service.trim(),
      category,
      identifier: identifier.trim(),
      secret: secret.trim(),
      ...(parsedTotpSecret ? { totpSecret: parsedTotpSecret } : {}),
      loginUrl: loginUrl.trim(),
      twoFactorEnabled: parsedTotpSecret ? true : twoFactorEnabled,
      notes: notes.trim(),
    });
    setService('');
    setCategory('Work');
    setIdentifier('');
    setSecret('');
    setTotpInput('');
    setLoginUrl('');
    setTwoFactorEnabled(true);
    setNotes('');
    setAccError('');
    setShowAccountForm(false);
  };

  const handleSaveInlineTotp = (accId: string) => {
    const trimmed = editingTotpValue.trim();
    if (!trimmed) {
      onUpdateAccountTotp?.(accId, '');
      setEditingTotpId(null);
      setEditingTotpValue('');
      setEditingTotpError('');
      return;
    }
    const parsed = parseTotpInput(trimmed);
    if (!parsed.valid) {
      setEditingTotpError(
        'Invalid key. Use a Base32 secret (min 16 chars) or otpauth:// URI.'
      );
      return;
    }
    onUpdateAccountTotp?.(accId, parsed.secret);
    setEditingTotpId(null);
    setEditingTotpValue('');
    setEditingTotpError('');
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(key);
      window.setTimeout(() => {
        setCopiedToken((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // Ignore
    }
  };

  const handleSendRealCtrlMail = async () => {
    const recipient = emailTo.trim();
    const subject = emailSubject.trim() || 'No Subject';
    const body = emailBody.trim();

    if (!recipient || !recipient.includes('@')) {
      setEmailFeedback('Enter a valid recipient email or @ctrl.local address.');
      return;
    }
    if (!subject && !body) {
      setEmailFeedback('Enter a subject or message body first.');
      return;
    }

    setSendingMail(true);
    try {
      const headers = await buildCallerHeaders();
      const res = await apiFetch('/api/mail/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          toAddress: recipient,
          subject,
          body,
        }),
      });
      const data = await readApiJson<{
        deliveredInternally?: boolean;
      }>(res);

      if (!res.ok || !data.ok) {
        setEmailFeedback(data.error || 'Unable to send message right now.');
        return;
      }

      onSaveEmail(recipient, subject, body, 'Sent');
      setEmailFeedback(
        data.deliveredInternally
          ? `Delivered instantaneously to ${recipient}'s CTRL Inbox.`
          : `Dispatched and recorded for ${recipient} inside CTRL Mail.`
      );
      setEmailTo('');
      setEmailSubject('');
      setEmailBody('');
      setMailView('Sent');
      void loadMailBox();
    } catch {
      setEmailFeedback('Network error while sending via CTRL Mail.');
    } finally {
      setSendingMail(false);
    }
  };

  const handleSaveDraftFolder = (folder: 'Draft' | 'Follow-Up') => {
    if (!emailSubject.trim() && !emailBody.trim()) {
      setEmailFeedback('Enter a subject or message body first.');
      return;
    }
    onSaveEmail(
      emailTo.trim() || 'Unspecified recipient',
      emailSubject.trim() || 'No Subject',
      emailBody.trim(),
      folder
    );
    setEmailFeedback(`Saved email under ${folder}.`);
    setMailView(folder);
  };

  const handleOpenMailMessage = async (msg: CtrlMailMessage) => {
    setExpandedMailId((prev) => (prev === msg.id ? null : msg.id));
    if (msg.direction === 'inbound' && !msg.read) {
      setServerInbox((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, read: true } : m))
      );
      try {
        const headers = await buildCallerHeaders();
        await apiFetch(`/api/mail/${encodeURIComponent(msg.id)}/read`, {
          method: 'POST',
          headers,
        });
      } catch {
        // Ignore
      }
    }
  };

  const handleDeleteServerMail = async (id: string) => {
    setServerInbox((prev) => prev.filter((m) => m.id !== id));
    setServerSent((prev) => prev.filter((m) => m.id !== id));
    try {
      const headers = await buildCallerHeaders();
      await apiFetch(`/api/mail/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#7B61FF]/30 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_comms_relay_1797273650168.jpg"
              alt="CTRL encrypted orbital communications and identity relay"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Accounts &amp; Email Hub
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Manage platform logins, live 2FA TOTP authenticators, and native
              CTRL Mail communications in one self-contained hub.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'accounts'
                ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Accounts ({accounts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('email')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'email'
                ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>
              CTRL Mail ({serverInbox.length + serverSent.length})
              {unreadCount > 0 ? ` · ${unreadCount} new` : ''}
            </span>
          </button>
        </div>
      </div>

      {activeTab === 'accounts' ? (
        <div className="space-y-6">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={accSearch}
                  onChange={(e) => setAccSearch(e.target.value)}
                  placeholder="Search accounts by platform or email..."
                  aria-label="Search accounts"
                  className="w-full rounded-xl bg-[#0A1322] border border-white/10 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div
                className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit"
                role="group"
                aria-label="Filter accounts by category"
              >
                {(['All', ...ACCOUNT_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAccCatFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      accCatFilter === cat
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAccountForm((prev) => !prev)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-auto"
            >
              {showAccountForm ? (
                <>
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Close Form</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Account</span>
                </>
              )}
            </button>
          </div>

          {/* Add Account Form */}
          {showAccountForm && (
            <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25">
              <h2 className="text-lg font-semibold text-white mb-4">
                Register Account &amp; 2FA Key
              </h2>
              <form onSubmit={handleAccountSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="acc-service"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Platform / Service
                    </label>
                    <input
                      id="acc-service"
                      type="text"
                      value={service}
                      onChange={(e) => {
                        setService(e.target.value);
                        if (accError) setAccError('');
                      }}
                      placeholder="e.g. Gmail, GitHub, AWS..."
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="acc-category"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Category
                    </label>
                    <select
                      id="acc-category"
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as AccountCategory)
                      }
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                    >
                      {ACCOUNT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="acc-identifier"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Email / Username
                    </label>
                    <input
                      id="acc-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (accError) setAccError('');
                      }}
                      placeholder="name@domain.com"
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="acc-secret"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Password / Recovery Hint (Optional)
                    </label>
                    <input
                      id="acc-secret"
                      type="password"
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      placeholder="Password or recovery hint..."
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="acc-url"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Login Portal URL (Optional)
                    </label>
                    <input
                      id="acc-url"
                      type="url"
                      value={loginUrl}
                      onChange={(e) => setLoginUrl(e.target.value)}
                      placeholder="https://github.com/login"
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07101F]/70 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="acc-totp"
                      className="text-xs font-medium text-slate-200 flex items-center gap-1.5"
                    >
                      <KeyRound
                        className="h-3.5 w-3.5 text-[#00E5FF]"
                        aria-hidden="true"
                      />
                      <span>
                        2FA Authenticator Key (Base32 Secret or otpauth:// URI —
                        Optional)
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setTotpInput(generateRandomBase32Secret(20));
                        setTwoFactorEnabled(true);
                        if (accError) setAccError('');
                      }}
                      className="text-xs font-medium text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      Generate New 2FA Key
                    </button>
                  </div>
                  <input
                    id="acc-totp"
                    type="text"
                    value={totpInput}
                    onChange={(e) => {
                      setTotpInput(e.target.value);
                      if (accError) setAccError('');
                    }}
                    placeholder="JBSWY3DPEHPK3PXP or otpauth://totp/..."
                    className="w-full rounded-xl bg-[#050B14] border border-white/10 px-3.5 py-2 font-mono text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={twoFactorEnabled}
                      onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#00E5FF]"
                    />
                    <span>Two-Factor Authentication (2FA) enabled</span>
                  </label>

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional notes (e.g. Primary billing email)..."
                    aria-label="Account notes"
                    className="flex-1 max-w-md rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>

                {accError && (
                  <p className="text-xs text-rose-400" role="alert">
                    {accError}
                  </p>
                )}

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAccountForm(false)}
                    className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
                  >
                    Save Account
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Accounts Grid */}
          {filteredAccounts.length === 0 ? (
            <div className="ctrl-glass rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">
                {accounts.length === 0
                  ? 'No accounts registered yet.'
                  : 'No accounts match your search.'}
              </p>
              <p className="text-xs text-slate-400">
                Add your Google, GitHub, Cloud, or Work accounts to manage
                logins and live 2FA codes directly inside CTRL.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAccounts.map((acc) => {
                const isRevealed = !!revealedSecrets[acc.id];
                const userCopyKey = `u-${acc.id}`;
                const secCopyKey = `s-${acc.id}`;
                const totpCopyKey = `t-${acc.id}`;
                const liveTotp = totpCodes[acc.id];
                const isEditingTotp = editingTotpId === acc.id;

                return (
                  <article
                    key={acc.id}
                    className="ctrl-glass rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-400">
                          <span className="font-mono text-[#00E5FF]">
                            {acc.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onToggleAccount2FA(acc.id)}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              acc.twoFactorEnabled
                                ? 'text-emerald-400'
                                : 'text-amber-300'
                            }`}
                          >
                            <ShieldCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              {acc.twoFactorEnabled ? '2FA On' : '2FA Off'}
                            </span>
                          </button>
                          {onUpdateAccountTotp && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingTotp) {
                                    setEditingTotpId(null);
                                    setEditingTotpError('');
                                  } else {
                                    setEditingTotpId(acc.id);
                                    setEditingTotpValue(acc.totpSecret || '');
                                    setEditingTotpError('');
                                  }
                                }}
                                className="text-[#7B61FF] hover:text-[#00E5FF] cursor-pointer"
                              >
                                {acc.totpSecret ? 'Edit 2FA Key' : 'Add 2FA Key'}
                              </button>
                            </>
                          )}
                        </div>

                        <h3 className="mt-1 text-base font-semibold text-white">
                          {acc.service}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {acc.loginUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenInApp?.({
                                title: acc.service,
                                url: acc.loginUrl!,
                                category: `${acc.category} Account Portal`,
                                description: `Account identifier: ${acc.identifier}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#07101F] px-2.5 py-1.5 text-xs font-medium text-[#00E5FF] hover:border-[#00E5FF]/40 cursor-pointer"
                          >
                            <span>Open in CTRL</span>
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteAccount(acc.id)}
                          aria-label={`Remove ${acc.service}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Live Built-In 2FA TOTP Authenticator */}
                    {liveTotp && (
                      <div className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] px-3.5 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <KeyRound
                              className="h-4 w-4 text-[#00E5FF]"
                              aria-hidden="true"
                            />
                            <span className="font-mono text-lg font-semibold tracking-widest text-[#00E5FF] tabular-nums">
                              {liveTotp.code.slice(0, 3)}{' '}
                              {liveTotp.code.slice(3)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                              {liveTotp.remainingSec}s
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(totpCopyKey, liveTotp.code)
                              }
                              aria-label="Copy 2FA code"
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] cursor-pointer"
                            >
                              {copiedToken === totpCopyKey ? (
                                <Check
                                  className="h-3 w-3 text-emerald-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>
                                {copiedToken === totpCopyKey ? 'Copied' : 'Copy'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] transition-all duration-500"
                            style={{
                              width: `${Math.round(
                                (liveTotp.remainingSec / liveTotp.periodSec) *
                                  100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Inline 2FA Key Editor */}
                    {isEditingTotp && (
                      <div className="rounded-xl border border-[#7B61FF]/35 bg-[#07101F] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-300">
                            Enter Base32 Secret or otpauth:// URI
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingTotpValue(generateRandomBase32Secret(20))
                            }
                            className="text-[11px] text-[#00E5FF] hover:underline cursor-pointer"
                          >
                            Generate Key
                          </button>
                        </div>
                        <input
                          type="text"
                          value={editingTotpValue}
                          onChange={(e) => {
                            setEditingTotpValue(e.target.value);
                            if (editingTotpError) setEditingTotpError('');
                          }}
                          placeholder="Leave blank to remove key..."
                          className="w-full rounded-lg bg-[#050B14] border border-white/10 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                        />
                        {editingTotpError && (
                          <p className="text-[11px] text-rose-400">
                            {editingTotpError}
                          </p>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTotpId(null)}
                            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveInlineTotp(acc.id)}
                            className="rounded-lg bg-[#00E5FF] px-3 py-1 text-xs font-semibold text-[#050B14] cursor-pointer"
                          >
                            Save Key
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Identifier row */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#07101F] px-3 py-2 text-xs">
                      <span className="font-mono text-slate-200 truncate">
                        {acc.identifier}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(userCopyKey, acc.identifier)}
                        aria-label="Copy username"
                        className="text-slate-400 hover:text-[#00E5FF] cursor-pointer shrink-0"
                      >
                        {copiedToken === userCopyKey ? (
                          <Check
                            className="h-3.5 w-3.5 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {/* Secret row */}
                    {acc.secret && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#07101F] px-3 py-2 text-xs">
                        <span className="font-mono text-slate-300 truncate">
                          {isRevealed
                            ? acc.secret
                            : '•'.repeat(Math.min(acc.secret.length, 16))}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSecrets((p) => ({
                                ...p,
                                [acc.id]: !p[acc.id],
                              }))
                            }
                            aria-label={
                              isRevealed ? 'Hide secret' : 'Show secret'
                            }
                            className="text-slate-400 hover:text-white cursor-pointer"
                          >
                            {isRevealed ? (
                              <EyeOff
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(secCopyKey, acc.secret)}
                            aria-label="Copy password"
                            className="text-slate-400 hover:text-[#00E5FF] cursor-pointer"
                          >
                            {copiedToken === secCopyKey ? (
                              <Check
                                className="h-3.5 w-3.5 text-emerald-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {acc.notes && (
                      <p className="text-xs text-slate-400">{acc.notes}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* NATIVE CTRL MAIL HUB */
        <div className="space-y-5">
          {/* Native Address Strip */}
          {myMailAddress && (
            <div className="ctrl-glass rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-[#00E5FF]/20">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="text-slate-400">
                  Your CTRL Address:{' '}
                  <strong className="font-mono text-[#00E5FF]">
                    {myMailAddress}
                  </strong>
                </span>
                {myCtrlAlias && myCtrlAlias !== myMailAddress && (
                  <span className="text-slate-400">
                    Internal Alias:{' '}
                    <span className="font-mono text-slate-200">
                      {myCtrlAlias}
                    </span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy('my-mail-addr', myCtrlAlias || myMailAddress)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                >
                  {copiedToken === 'my-mail-addr' ? (
                    <Check
                      className="h-3.5 w-3.5 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {copiedToken === 'my-mail-addr' ? 'Copied' : 'Copy Address'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadMailBox()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingInbox ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Composer */}
            <section className="ctrl-glass rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-white">
                  Compose &amp; Send Mail
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onOpenInApp?.({
                      title: 'Webmail Portal',
                      url: 'https://mail.google.com',
                      category: 'Email Connector',
                      description:
                        'Inspect external webmail availability without leaving CTRL.',
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#00E5FF] hover:underline cursor-pointer"
                >
                  <span>Open External Portal in CTRL</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              {/* Reachable CTRL Directory */}
              {mailDirectory.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-400">
                    CTRL Directory (Instant Internal Delivery):
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                    {mailDirectory.map((entry) => (
                      <button
                        key={entry.address}
                        type="button"
                        onClick={() => setEmailTo(entry.address)}
                        className="rounded-lg border border-white/10 bg-[#07101F] px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#00E5FF]/50 hover:text-[#00E5FF] transition-colors cursor-pointer"
                      >
                        {entry.displayName} · {entry.address}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Built-in Smart Templates */}
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">Quick Templates:</p>
                <div className="flex flex-wrap gap-2">
                  {EMAIL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setEmailSubject(tpl.subject);
                        setEmailBody(tpl.buildBody(operatorName));
                        setEmailFeedback(`Applied "${tpl.label}" template.`);
                      }}
                      className="rounded-lg border border-white/10 bg-[#07101F] px-3 py-1.5 text-xs text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="email-to"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    To
                  </label>
                  <input
                    id="email-to"
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="user@ctrl.local or recipient@example.com"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="email-subject"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Subject
                  </label>
                  <input
                    id="email-subject"
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Email subject..."
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="email-body"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Message
                  </label>
                  <textarea
                    id="email-body"
                    rows={6}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Write your message..."
                    className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>

              {emailFeedback && (
                <p className="text-xs font-mono text-[#00E5FF]" role="status">
                  {emailFeedback}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={sendingMail}
                  onClick={() => void handleSendRealCtrlMail()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{sendingMail ? 'Sending...' : 'Send via CTRL Mail'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'email-compose-copy',
                      `To: ${emailTo}\nSubject: ${emailSubject}\n\n${emailBody}`
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer whitespace-nowrap"
                >
                  {copiedToken === 'email-compose-copy' ? (
                    <Check
                      className="h-4 w-4 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {copiedToken === 'email-compose-copy'
                      ? 'Copied'
                      : 'Copy Email'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveDraftFolder('Draft')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/5 cursor-pointer whitespace-nowrap"
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Draft</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveDraftFolder('Follow-Up')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/5 cursor-pointer whitespace-nowrap"
                >
                  <span>Flag Follow-Up</span>
                </button>
              </div>
            </section>

            {/* Live Inbox, Sent & Drafts */}
            <section className="ctrl-glass rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Inbox
                    className="h-4 w-4 text-[#00E5FF]"
                    aria-hidden="true"
                  />
                  <span>CTRL Mailbox</span>
                </h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {unreadCount > 0
                    ? `${unreadCount} unread`
                    : `${serverInbox.length} inbox · ${serverSent.length} sent`}
                </span>
              </div>

              <div
                className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8"
                role="group"
                aria-label="Mailbox folders"
              >
                {(
                  [
                    {
                      id: 'Inbox',
                      label:
                        unreadCount > 0
                          ? `Inbox (${unreadCount})`
                          : `Inbox (${serverInbox.length})`,
                    },
                    { id: 'Sent', label: `Sent (${serverSent.length})` },
                    {
                      id: 'Draft',
                      label: `Drafts (${emails.filter((e) => e.folder === 'Draft').length})`,
                    },
                    {
                      id: 'Follow-Up',
                      label: `Follow-Up (${emails.filter((e) => e.folder === 'Follow-Up').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMailView(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      mailView === tab.id
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {mailView === 'Inbox' || mailView === 'Sent' ? (
                (() => {
                  const list = mailView === 'Inbox' ? serverInbox : serverSent;
                  if (list.length === 0) {
                    return (
                      <div className="py-10 text-center border-t border-white/8">
                        <p className="text-sm text-slate-400">
                          {mailView === 'Inbox'
                            ? 'Your CTRL Inbox is empty.'
                            : 'No sent messages yet.'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {mailView === 'Inbox'
                            ? 'Messages sent to your CTRL address arrive here in real time.'
                            : 'Send a message from the composer on the left.'}
                        </p>
                      </div>
                    );
                  }
                  return (
                    <ul className="divide-y divide-white/8 border-t border-white/8 max-h-[440px] overflow-y-auto">
                      {list.map((msg) => {
                        const isExpanded = expandedMailId === msg.id;
                        return (
                          <li key={msg.id} className="py-3.5 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => void handleOpenMailMessage(msg)}
                                className="text-left min-w-0 flex-1 cursor-pointer group"
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                                  {msg.direction === 'inbound' && !msg.read && (
                                    <span className="font-mono text-[#00E5FF] font-semibold">
                                      NEW
                                    </span>
                                  )}
                                  <span className="truncate font-mono text-slate-300">
                                    {mailView === 'Inbox'
                                      ? `From: ${msg.fromName} <${msg.fromAddress}>`
                                      : `To: ${msg.toAddress}`}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {new Date(msg.createdAt).toLocaleTimeString(
                                      [],
                                      { hour: '2-digit', minute: '2-digit' }
                                    )}
                                  </span>
                                </div>
                                <p className="text-sm font-semibold text-white group-hover:text-[#00E5FF] truncate mt-0.5">
                                  {msg.subject}
                                </p>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                {mailView === 'Inbox' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEmailTo(msg.fromAddress);
                                      setEmailSubject(
                                        msg.subject.startsWith('Re:')
                                          ? msg.subject
                                          : `Re: ${msg.subject}`
                                      );
                                      setEmailBody(
                                        `\n\n--- Original Message ---\nFrom: ${msg.fromAddress}\n${msg.body}`
                                      );
                                      setEmailFeedback(
                                        `Replying to ${msg.fromAddress}.`
                                      );
                                    }}
                                    aria-label={`Reply to ${msg.subject}`}
                                    className="text-slate-400 hover:text-[#00E5FF] p-1 cursor-pointer"
                                  >
                                    <Reply
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDeleteServerMail(msg.id)
                                  }
                                  aria-label={`Delete message ${msg.subject}`}
                                  className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="rounded-xl border border-white/10 bg-[#07101F] p-3 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                                {msg.body}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()
              ) : filteredArchiveEmails.length === 0 ? (
                <div className="py-10 text-center border-t border-white/8">
                  <p className="text-sm text-slate-400">
                    No {mailView.toLowerCase()} items yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Save drafts or flag follow-ups from the composer on the
                    left.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/8 border-t border-white/8">
                  {filteredArchiveEmails.map((em) => (
                    <li key={em.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEmailTo(
                              em.to === 'Unspecified recipient' ? '' : em.to
                            );
                            setEmailSubject(em.subject);
                            setEmailBody(em.body);
                            setEmailFeedback(
                              `Loaded "${em.subject}" into composer.`
                            );
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          <div className="flex items-baseline gap-2 text-xs text-slate-400">
                            <span className="font-mono text-[#00E5FF]">
                              {em.folder}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{em.to}</span>
                          </div>
                          <p className="text-sm font-semibold text-white group-hover:text-[#00E5FF] truncate mt-0.5">
                            {em.subject}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteEmail(em.id)}
                          aria-label={`Delete email ${em.subject}`}
                          className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};

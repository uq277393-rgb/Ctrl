import React, { useState } from 'react';
import {
  Crown,
  CheckCircle2,
  Lock,
  KeyRound,
  Send,
  Smartphone,
  ShieldCheck,
  Clock,
  XCircle,
  Building2,
  UserCheck,
  Receipt,
} from 'lucide-react';
import type { MembershipPlanId, MembershipStatusPayload } from '../types';
import { apiFetch, readApiJson } from '../utils/api';

interface MembershipPageProps {
  membership: MembershipStatusPayload;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onMembershipRefresh: () => Promise<void>;
  onOpenMobileRobot: () => void;
}

interface PaidPlanOption {
  id: Exclude<MembershipPlanId, 'free_local' | 'admin_verified'>;
  segment: 'local' | 'company';
  title: string;
  cycle: 'monthly' | 'yearly';
  priceLabel: string;
  pricePkr: number;
  deviceLimit: number;
  badge: string;
  features: string[];
}

const PAID_PLANS: PaidPlanOption[] = [
  {
    id: 'personal_monthly',
    segment: 'local',
    title: 'Personal Pro Monthly',
    cycle: 'monthly',
    priceLabel: 'PKR 1,299 / month',
    pricePkr: 1299,
    deviceLimit: 10,
    badge: 'LOCAL PRO · MONTHLY',
    features: [
      'Full CTRL Mind AI, Projects, Accounts & CTRL Mail',
      'Web-SSH Terminal, MQTT IoT Bridge & Developer APIs',
      '24/7 Server Scheduler, Webhooks & Cyber Vault',
      'Up to 10 paired mobile & desktop devices',
    ],
  },
  {
    id: 'personal_yearly',
    segment: 'local',
    title: 'Personal Pro Yearly',
    cycle: 'yearly',
    priceLabel: 'PKR 25,000 / year',
    pricePkr: 25000,
    deviceLimit: 10,
    badge: 'LOCAL PRO · ANNUAL',
    features: [
      'Everything in Personal Pro unlocked for 365 days',
      'Single annual billing & priority Admin support',
      'Full automation, AI, SSH & IoT remote modules',
      'Up to 10 paired mobile & desktop devices',
    ],
  },
  {
    id: 'company_monthly',
    segment: 'company',
    title: 'Company Enterprise Monthly',
    cycle: 'monthly',
    priceLabel: 'PKR 5,000 / month',
    pricePkr: 5000,
    deviceLimit: 50,
    badge: 'BIG COMPANIES · MONTHLY',
    features: [
      'Built for companies, IT teams & multi-device fleets',
      'Up to 50 paired mobile robots, servers & workstations',
      'Full SSH Gateway, MQTT IoT fleets & 24/7 Schedules',
      'Company profile tag & dedicated Admin fleet support',
    ],
  },
  {
    id: 'company_yearly',
    segment: 'company',
    title: 'Company Enterprise Yearly',
    cycle: 'yearly',
    priceLabel: 'PKR 50,000 / year',
    pricePkr: 50000,
    deviceLimit: 50,
    badge: 'BIG COMPANIES · BEST VALUE',
    features: [
      'Full 365-day Enterprise License (save PKR 10,000/yr)',
      'Up to 50 paired mobile robots, servers & workstations',
      'Full AI, Automation Webhooks, Mail & AES-256 Vault',
      'Priority corporate onboarding & security audit logs',
    ],
  },
];

export const MembershipPage: React.FC<MembershipPageProps> = ({
  membership,
  getAuthHeaders,
  onMembershipRefresh,
  onOpenMobileRobot,
}) => {
  const [segmentTab, setSegmentTab] = useState<'local' | 'company'>('local');
  const [selectedPlanId, setSelectedPlanId] =
    useState<PaidPlanOption['id']>('personal_monthly');
  const [organizationName, setOrganizationName] = useState(
    membership.organizationName || ''
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [reason, setReason] = useState('');

  const [activationCode, setActivationCode] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [requestBusy, setRequestBusy] = useState(false);
  const [requestMsg, setRequestMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const isProOrAdmin =
    membership.tier === 'member' || membership.tier === 'admin';
  const selectedPlan =
    PAID_PLANS.find((p) => p.id === selectedPlanId) || PAID_PLANS[0];
  const visiblePlans = PAID_PLANS.filter((p) => p.segment === segmentTab);

  const handleSelectSegment = (seg: 'local' | 'company') => {
    setSegmentTab(seg);
    setSelectedPlanId(seg === 'local' ? 'personal_monthly' : 'company_monthly');
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = activationCode.trim().toUpperCase();
    if (!clean) return;
    setRedeemBusy(true);
    setRedeemMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/membership/redeem', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code: clean }),
      });
      const data = await readApiJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !data.ok) {
        setRedeemMsg({
          ok: false,
          text: data.error || 'Could not redeem activation code.',
        });
      } else {
        setRedeemMsg({
          ok: true,
          text: 'Membership activated! All CTRL platform modules are now unlocked.',
        });
        setActivationCode('');
        await onMembershipRefresh();
      }
    } catch {
      setRedeemMsg({ ok: false, text: 'Unable to reach CTRL server. Please try again.' });
    } finally {
      setRedeemBusy(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestBusy(true);
    setRequestMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/membership/request', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          planId: selectedPlan.id,
          organizationName: organizationName.trim(),
          paymentReference: paymentReference.trim(),
          reason:
            reason.trim() ||
            `Paid plan request: ${selectedPlan.title} (${selectedPlan.priceLabel})`,
        }),
      });
      const data = await readApiJson<{
        ok?: boolean;
        error?: string;
        updatedPending?: boolean;
      }>(res);
      if (!res.ok || !data.ok) {
        setRequestMsg({
          ok: false,
          text: data.error || 'Unable to submit membership order.',
        });
      } else {
        setRequestMsg({
          ok: true,
          text: data.updatedPending
            ? `Updated your pending request to ${selectedPlan.title} (${selectedPlan.priceLabel}). Admin can activate it instantly.`
            : `Order submitted for ${selectedPlan.title} (${selectedPlan.priceLabel}). CTRL Admin can activate your membership anytime.`,
        });
        setReason('');
        await onMembershipRefresh();
      }
    } catch {
      setRequestMsg({ ok: false, text: 'Unable to reach CTRL server. Please try again.' });
    } finally {
      setRequestBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Current Plan Header */}
      <section className="ctrl-glass rounded-2xl p-6 border border-[#00E5FF]/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${
              isProOrAdmin
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-[#7B61FF]/40 bg-[#7B61FF]/15 text-[#7B61FF]'
            }`}
          >
            {isProOrAdmin ? (
              <Crown className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Smartphone className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-xs font-mono text-[#00E5FF]">
              CTRL MEMBERSHIP &amp; ENTERPRISE BILLING
            </p>
            <h1 className="text-2xl font-semibold text-white mt-0.5">
              {membership.tier === 'admin'
                ? 'Verified Admin Plan'
                : membership.tier === 'member'
                  ? membership.planName || 'Pro Membership Active'
                  : 'Local Free Tier (Mobile Only)'}
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              {isProOrAdmin
                ? `Full platform unlocked · Up to ${membership.maxDevices || 10} paired devices${
                    membership.organizationName
                      ? ` · Organization: ${membership.organizationName}`
                      : ''
                  }${
                    membership.expiresAt
                      ? ` · Valid until ${new Date(membership.expiresAt).toLocaleDateString()}`
                      : ''
                  }.`
                : 'Free Local accounts operate their own Mobile Robot (up to 2 devices). Upgrade to Personal Pro or Company Enterprise below, or ask Admin to turn on membership.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenMobileRobot}
          className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          <span>My Mobile Robot</span>
        </button>
      </section>

      {/* Pricing Plans Selector */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-white">
              Choose Local Pro or Big Company Enterprise Plan
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Direct billing without external paid payment APIs — Admin can also
              activate or adjust any membership instantly.
            </p>
          </div>

          <div
            className="inline-flex rounded-xl bg-[#0A1322] border border-white/10 p-1 w-fit"
            role="tablist"
            aria-label="Membership plan category"
          >
            <button
              type="button"
              role="tab"
              aria-selected={segmentTab === 'local'}
              onClick={() => handleSelectSegment('local')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                segmentTab === 'local'
                  ? 'bg-[#00E5FF] text-[#050B14]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Local / Personal</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={segmentTab === 'company'}
              onClick={() => handleSelectSegment('company')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                segmentTab === 'company'
                  ? 'bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] text-[#050B14]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Big Companies</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Free Baseline Card */}
          <div className="ctrl-glass rounded-2xl p-6 space-y-4 border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-400">
                FREE STARTER
              </span>
              <span className="text-xs font-mono text-[#00E5FF]">
                {membership.tier === 'local' ? 'CURRENT PLAN' : 'BASE TIER'}
              </span>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">
                Local Free User
              </h3>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                PKR 0{' '}
                <span className="text-xs font-normal text-slate-400">
                  / forever
                </span>
              </p>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#00E5FF] shrink-0 mt-0.5" />
                <span>Command Center basics &amp; Download App</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#00E5FF] shrink-0 mt-0.5" />
                <span>Control up to 2 personal mobile phones</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#00E5FF] shrink-0 mt-0.5" />
                <span>Mobile Robot App Launcher &amp; 2FA PIN Security</span>
              </li>
              <li className="flex items-start gap-2 text-slate-500">
                <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Pro AI, SSH/IoT, Automation &amp; Vault locked</span>
              </li>
            </ul>
          </div>

          {/* 2 Paid Cards for Active Segment */}
          {visiblePlans.map((plan) => {
            const isSelected = selectedPlanId === plan.id;
            const isActivePlan = membership.planId === plan.id;
            return (
              <div
                key={plan.id}
                className={`ctrl-glass rounded-2xl p-6 space-y-4 border transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-[#00E5FF] bg-gradient-to-br from-[#071326] to-[#0E1930] shadow-[0_0_28px_rgba(0,229,255,0.14)]'
                    : 'border-white/15 hover:border-white/30'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-emerald-400">
                      {plan.badge}
                    </span>
                    {isActivePlan && (
                      <span className="text-[11px] font-mono text-[#00E5FF]">
                        ACTIVE
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-semibold text-white">
                      {plan.title}
                    </h3>
                    <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                      PKR {plan.pricePkr.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        / {plan.cycle === 'monthly' ? 'month' : 'year'}
                      </span>
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-200">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#00E5FF] text-[#050B14]'
                      : 'border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF]/20'
                  }`}
                >
                  {isSelected
                    ? `Selected · PKR ${plan.pricePkr.toLocaleString()}`
                    : `Select ${plan.cycle === 'monthly' ? 'Monthly' : 'Yearly'} Plan`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Paid Order Submission + Activation Code */}
      {membership.tier !== 'admin' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Paid Membership Order / Request */}
          <form
            onSubmit={handleSubmitRequest}
            className="ctrl-glass rounded-2xl p-6 space-y-4 border border-[#00E5FF]/25"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#00E5FF]" />
                <h3 className="text-base font-semibold text-white">
                  Activate Paid Plan: {selectedPlan.title}
                </h3>
              </div>
              <span className="text-xs font-mono text-emerald-300">
                {selectedPlan.priceLabel}
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 text-xs text-slate-300 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Plan Tier</span>
                <span className="font-semibold text-white">
                  {selectedPlan.segment === 'company'
                    ? 'Big Company / Enterprise'
                    : 'Local / Personal Pro'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Paired Device Limit</span>
                <span className="font-mono text-[#00E5FF]">
                  Up to {selectedPlan.deviceLimit} devices
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Amount Payable</span>
                <span className="font-mono font-semibold text-emerald-400">
                  PKR {selectedPlan.pricePkr.toLocaleString()} (
                  {selectedPlan.cycle})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  {selectedPlan.segment === 'company'
                    ? 'Company / Organization Name'
                    : 'Name or Team (Optional)'}
                </label>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder={
                    selectedPlan.segment === 'company'
                      ? 'e.g., Acme Tech Pvt Ltd'
                      : 'Personal / Solo Operator'
                  }
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Payment Ref / Txn ID (Bank / JazzCash / Invoice)
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g., TID-948201 or Pay on Invoice"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional note for Admin (e.g., devices count, deployment needs)..."
              aria-label="Membership request note"
              className="w-full resize-none rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#7B61FF]"
            />

            {requestMsg && (
              <p
                className={`text-xs ${
                  requestMsg.ok ? 'text-emerald-300' : 'text-rose-400'
                }`}
                role="status"
              >
                {requestMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={requestBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>
                {requestBusy
                  ? 'Submitting Plan Request...'
                  : `Request Activation · PKR ${selectedPlan.pricePkr.toLocaleString()}`}
              </span>
            </button>
          </form>

          {/* Redeem Activation Code */}
          <form
            onSubmit={handleRedeemCode}
            className="ctrl-glass rounded-2xl p-6 space-y-4 border border-white/10 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#00E5FF]" />
                <h3 className="text-base font-semibold text-white">
                  Instant Unlock via Activation Code
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Already received a license code from CTRL Admin after payment or
                corporate onboarding? Enter it below to unlock Personal Pro or
                Company Enterprise immediately.
              </p>

              <input
                type="text"
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value)}
                placeholder="CTRL-PRO-XXXXXX-XXXXXX"
                aria-label="Pro activation code"
                className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 font-mono text-sm uppercase text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />

              {redeemMsg && (
                <p
                  className={`text-xs ${
                    redeemMsg.ok ? 'text-emerald-300' : 'text-rose-400'
                  }`}
                  role="status"
                >
                  {redeemMsg.text}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={redeemBusy || !activationCode.trim()}
              className="w-full rounded-xl bg-[#00E5FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-45 cursor-pointer"
            >
              {redeemBusy ? 'Validating Code...' : 'Redeem License Code'}
            </button>
          </form>
        </section>
      )}

      {/* Request History */}
      {membership.myRequests.length > 0 && (
        <section className="ctrl-glass rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">
            Your Membership Orders &amp; Requests
          </h3>
          <ul className="space-y-2">
            {membership.myRequests.map((req) => (
              <li
                key={req.id}
                className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-white">
                    {req.planLabel || 'Pro Membership'}
                    {typeof req.pricePkr === 'number' && req.pricePkr > 0
                      ? ` · PKR ${req.pricePkr.toLocaleString()}`
                      : ''}
                    {req.organizationName ? ` · ${req.organizationName}` : ''}
                  </p>
                  {req.paymentReference && (
                    <p className="font-mono text-[11px] text-[#00E5FF]">
                      Payment Ref: {req.paymentReference}
                    </p>
                  )}
                  <p className="text-slate-300">{req.reason}</p>
                  <p className="text-slate-500 tabular-nums">
                    Submitted {new Date(req.createdAt).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono shrink-0 ${
                    req.status === 'approved'
                      ? 'text-emerald-400'
                      : req.status === 'rejected'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                  }`}
                >
                  {req.status === 'approved' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : req.status === 'rejected' ? (
                    <XCircle className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  <span className="uppercase">{req.status}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

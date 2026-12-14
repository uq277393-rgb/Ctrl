import React from 'react';
import { Lock, Crown, Smartphone, ArrowRight } from 'lucide-react';

interface MembershipLockGateProps {
  featureName: string;
  description: string;
  onUpgradeClick: () => void;
  onMobileControlClick?: () => void;
}

export const MembershipLockGate: React.FC<MembershipLockGateProps> = ({
  featureName,
  description,
  onUpgradeClick,
  onMobileControlClick,
}) => {
  return (
    <div className="ctrl-glass rounded-2xl p-8 sm:p-12 text-center border border-[#7B61FF]/35 max-w-2xl mx-auto space-y-5">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7B61FF]/20 to-[#00E5FF]/20 border border-[#7B61FF]/40 text-[#00E5FF]">
        <Lock className="h-7 w-7" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <p className="text-xs font-mono text-[#7B61FF]">
          PRO MEMBERSHIP REQUIRED
        </p>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">
          {featureName} is Reserved for Pro Members
        </h2>
        <p className="text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
          {description}
        </p>
        <p className="text-xs font-mono text-[#00E5FF]">
          Local Pro: PKR 1,299/mo or 25,000/yr · Big Companies: PKR 5,000/mo or 50,000/yr
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={onUpgradeClick}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          <Crown className="h-4 w-4" aria-hidden="true" />
          <span>Unlock Pro Membership</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        {onMobileControlClick && (
          <button
            type="button"
            onClick={onMobileControlClick}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#07101F] px-5 py-2.5 text-sm font-medium text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
            <span>Open My Mobile Robot (Free)</span>
          </button>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { Check } from 'lucide-react';

interface ConsentCheckboxProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description: React.ReactNode;
  accent?: 'cyan' | 'emerald';
  compact?: boolean;
}

export const ConsentCheckbox: React.FC<ConsentCheckboxProps> = ({
  id,
  checked,
  onChange,
  title,
  description,
  accent = 'cyan',
  compact = false,
}) => {
  const checkedBorder =
    accent === 'emerald'
      ? 'border-emerald-400/60 bg-emerald-500/10'
      : 'border-[#00E5FF]/60 bg-[#00E5FF]/10';
  const boxChecked =
    accent === 'emerald'
      ? 'border-emerald-400 bg-emerald-400 text-[#050B14]'
      : 'border-[#00E5FF] bg-[#00E5FF] text-[#050B14]';

  return (
    <label
      htmlFor={id}
      className={`flex items-start gap-3 rounded-xl border transition-colors cursor-pointer select-none ${
        compact ? 'p-2.5 text-[11px]' : 'p-3.5 text-xs'
      } ${
        checked
          ? checkedBorder
          : 'border-white/15 bg-[#050B14]/80 hover:border-white/30'
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex shrink-0 items-center justify-center rounded-md border-2 transition-all ${
          compact ? 'h-4 w-4' : 'h-5 w-5'
        } ${checked ? boxChecked : 'border-slate-400/70 bg-[#07101F]'}`}
      >
        {checked && <Check className={compact ? 'h-3 w-3 stroke-[3]' : 'h-3.5 w-3.5 stroke-[3]'} />}
      </span>
      <span className="text-slate-200 leading-relaxed min-w-0">
        <strong className={checked ? 'text-white' : 'text-slate-100'}>
          {title}
        </strong>{' '}
        {description}
        <span
          className={`ml-2 inline-block font-mono text-[10px] font-semibold uppercase tracking-wide ${
            checked
              ? accent === 'emerald'
                ? 'text-emerald-300'
                : 'text-[#00E5FF]'
              : 'text-amber-300/90'
          }`}
        >
          {checked ? '✓ Checked' : 'Tap to tick'}
        </span>
      </span>
    </label>
  );
};

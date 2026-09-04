import { ReactNode } from 'react';

export function FieldLabel({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-1.5">
      <p
        className="text-[10px] font-bold uppercase tracking-widest text-mute"
        style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
      >
        {children}
      </p>
      {hint && (
        <p
          className="mt-0.5 text-[11px] text-mute"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextInput(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  max?: string | number;
  min?: string | number;
}) {
  return (
    <input
      type={props.type ?? 'text'}
      value={props.value}
      onChange={e => props.onChange(e.target.value)}
      placeholder={props.placeholder}
      max={props.max}
      min={props.min}
      className="w-full rounded-lg border border-ink/15 px-3 py-2 text-base text-ink transition-colors placeholder:text-mute focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    />
  );
}

export function SelectInput(props: {
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      value={props.value}
      onChange={e => props.onChange(e.target.value)}
      className="w-full rounded-lg border border-ink/15 bg-surface px-3 py-2 text-base text-ink transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    >
      {props.children}
    </select>
  );
}

export function TextAreaInput(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      value={props.value}
      onChange={e => props.onChange(e.target.value)}
      placeholder={props.placeholder}
      rows={props.rows ?? 3}
      className="w-full px-3 py-2 text-sm transition-colors border rounded-lg border-ink/15 text-ink placeholder:text-mute focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 resize-none"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    />
  );
}

export function PrimaryButton(props: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={props.type ?? 'button'}
      onClick={props.onClick}
      disabled={props.disabled}
      className="px-4 py-2 text-sm font-bold text-white bg-[#D83A2E] rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    >
      {props.children}
    </button>
  );
}

export function GhostButton(props: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className="px-3 py-2 text-sm font-medium text-ink-2 rounded-lg hover:bg-ink/5 transition-colors disabled:opacity-50"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    >
      {props.children}
    </button>
  );
}

export const ENVELOPE_CATEGORIES: { value: string; label: string }[] = [
  { value: 'fixed', label: 'Fixed' },
  { value: 'household', label: 'Household' },
  { value: 'transport', label: 'Transport' },
  { value: 'family', label: 'Family' },
  { value: 'regulation', label: 'Regulation' },
  { value: 'leisure', label: 'Leisure' },
  { value: 'debt', label: 'Debt' },
  { value: 'savings', label: 'Savings' },
  { value: 'buffer', label: 'Buffer' },
];

export const ROLLOVER_OPTIONS: { value: string; label: string }[] = [
  { value: 'reset', label: 'Reset each cycle (anything unspent disappears)' },
  { value: 'carry', label: 'Carry remainder into the next cycle' },
  { value: 'absorb_buffer', label: 'Absorb remainder into Buffer envelope' },
];

import { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  className?: string;
}

export function StatCard({ label, value, sub, icon, className = '' }: StatCardProps) {
  return (
    <div
      className={`rounded-xl border border-ink/10 bg-white/60 hover:bg-white transition-colors p-3 flex flex-col gap-1 ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className="eyebrow"
          style={{ fontSize: 9.5, letterSpacing: '.12em' }}
        >
          {label}
        </p>
        {icon && <span className="text-mute">{icon}</span>}
      </div>
      <p
        className="leading-none text-ink"
        style={{
          fontFamily: 'Fraunces, ui-serif',
          fontWeight: 300,
          fontSize: 30,
          fontVariationSettings: '"opsz" 144',
        }}
      >
        {value}
      </p>
      {sub && (
        <p
          className="text-[10px] text-mute"
          style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

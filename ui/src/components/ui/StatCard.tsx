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
    <div className={`bg-white rounded-lg border border-stone-200 p-4 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-stone-400 font-medium uppercase tracking-wide">{label}</p>
        {icon && <span className="text-stone-400">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-bold text-stone-900 font-display">{value}</p>
      {sub && <p className="mt-1 text-xs text-stone-400">{sub}</p>}
    </div>
  );
}

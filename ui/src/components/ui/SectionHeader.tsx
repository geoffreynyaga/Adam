import { ReactNode } from 'react';

interface SectionHeaderProps {
  title: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, action, className = '' }: SectionHeaderProps) {
  return (
    <div className={`flex items-center justify-between mb-3 ${className}`}>
      <h2 className="text-sm font-semibold text-stone-700 uppercase tracking-wide">{title}</h2>
      {action && <div className="text-sm">{action}</div>}
    </div>
  );
}

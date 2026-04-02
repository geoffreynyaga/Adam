import { daysFromNow, formatDate } from '@/lib/utils';

interface DeadlineLabelProps {
  deadline: string; // ISO date
  className?: string;
}

export function DeadlineLabel({ deadline, className = '' }: DeadlineLabelProps) {
  const days = daysFromNow(deadline);

  let color = 'text-stone-400';
  if (days < 0) color = 'text-[#DC2626]';
  else if (days <= 2) color = 'text-[#D97706]';

  const label =
    days < 0
      ? `${Math.abs(days)}d overdue`
      : days === 0
      ? 'Due today'
      : days === 1
      ? 'Due tomorrow'
      : formatDate(deadline);

  return (
    <span className={`text-xs ${color} ${className}`}>
      {label}
    </span>
  );
}

import { Priority, getThemeTier } from '@/lib/taskThemes';
import { cn } from '@/lib/utils';

interface TaskDifficultyChipProps {
  priority: Priority;
  iconSize?: number;
  showLabel?: boolean;
  className?: string;
}

export function TaskDifficultyChip({
  priority,
  iconSize = 10,
  showLabel = true,
  className,
}: TaskDifficultyChipProps) {
  const tier = getThemeTier(priority);
  const TierIcon = tier.Icon;

  return (
    <span
      className={cn('inline-flex items-center gap-1', className)}
      aria-label={tier.label}
      title={tier.label}
    >
      <TierIcon size={iconSize} aria-hidden="true" />
      {showLabel && tier.shortLabel}
    </span>
  );
}

import { Task, UrgencyLevel } from '@/types';
import { cn } from '@/lib/utils';
import { daysFromNow, formatMinutes } from '@/lib/datetime';
import { getUrgencyLevel } from '@/lib/urgency';

import { BossIndicator } from '@/components/ui/BossIndicator';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';
import { CountdownTimer } from '@/components/ui/CountdownTimer';

// ─── Urgency label ───────────────────────────────────────────────────────────
// Plain text label, no boxes or borders. Overdue gets darker text.

function UrgencyLabel({ label, urgency }: { label: string; urgency: UrgencyLevel }) {
  const isOverdue = urgency === 'critical' || urgency === 'overdue';
  return (
    <span
      className={cn(
        'text-[10px] font-medium tracking-wide',
        isOverdue ? 'text-stone-700' : 'text-stone-500',
      )}
      style={{ fontFamily: 'Syne, ui-sans-serif' }}
    >
      {label}
    </span>
  );
}

// ─── Urgency metadata ─────────────────────────────────────────────────────────

interface UrgencyMeta {
  labelText: string;
}

function getMeta(urgency: UrgencyLevel, deadline?: string): UrgencyMeta {
  const days = deadline ? daysFromNow(deadline) : 0;
  const absDays = Math.abs(days);

  switch (urgency) {
    case 'critical':
    case 'overdue':
      return { labelText: `overdue · ${absDays}d` };
    case 'due-today':
      return { labelText: 'due today' };
    case 'urgent':
      return { labelText: 'tomorrow' };
    default:
      return { labelText: '' };
  }
}

// ─── Hourglass icon — effort estimate ─────────────────────────────────────────

function HourglassIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none"
         stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 2h8M4 14h8" />
      <path d="M5 2v2.5L8 8l3-3.5V2" />
      <path d="M5 14v-2.5L8 8l3 3.5V14" />
    </svg>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────
// Design approach: all cards share the same white background. Urgency is
// communicated through typography (weight, size, tracking) and a small
// pulsing dot for overdue items. This follows the pattern used by Calm and
// Nike Training Club where intensity is felt through density and weight,
// not background color fills.

interface UrgentTaskCardProps {
  task: Task;
  size?: 'normal' | 'large';
  rotation?: string;
  isHero?: boolean;
  onClick?: () => void;
}

export function UrgentTaskCard({ task, size = 'normal', rotation, isHero = false, onClick }: UrgentTaskCardProps) {
  const urgency    = getUrgencyLevel(task.deadline);
  const meta       = getMeta(urgency, task.deadline);
  const isBoss     = task.villainLevel === 'boss';
  const isCritical = urgency === 'critical';
  const isLarge    = size === 'large';

  const currentSubtask = task.subtasks?.find(
    s => s.id === task.currentSubtaskId && s.status === 'active'
  );

  const tilt = rotation ?? (isLarge ? '-rotate-1' : 'rotate-1');

  return (
    <div
      onClick={onClick}
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
      className={cn(
        'relative rounded-2xl border cursor-pointer transition-all duration-300 group',
        'hover:rotate-0 hover:-translate-y-1 hover:shadow-md',
        tilt,
        // All cards: white bg, stone border. Critical gets a heavier border.
        isCritical
          ? 'bg-white border-stone-400 shadow-sm'
          : 'bg-white border-stone-200 shadow-sm',
        isLarge ? 'p-7' : 'p-5',
      )}
    >
      {/* Row 1 -- source icon + urgency badge + optional pulsing dot */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <TaskSourceIcon source={task.source} size={isLarge ? 22 : 18} />
          {isCritical && (
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-stone-900 animate-pulse" />
          )}
          {meta.labelText && <UrgencyLabel label={meta.labelText} urgency={urgency} />}
          {isBoss && <BossIndicator />}
        </div>
        <span className="text-[11px] text-stone-400">
          {task.jobContext.replace('_', ' ')}
        </span>
      </div>

      {/* Title -- critical tasks get heavier weight and tighter tracking */}
      <p
        className={cn(
          'leading-snug text-stone-900',
          isLarge
            ? isCritical
              ? 'text-xl font-semibold'
              : 'text-lg font-medium'
            : isCritical
              ? 'text-sm font-semibold'
              : 'text-sm font-medium',
        )}
      >
        {task.title}
      </p>

      {/* Project -- zsh-style indent under title */}
      {task.project && (
        <div className="flex items-center gap-1.5 mt-1">
          <span className="select-none text-xs font-mono text-stone-300">└</span>
          <p className="text-xs truncate text-stone-400">{task.project.title}</p>
        </div>
      )}

      {/* Active subtask */}
      {currentSubtask && (
        <div className="flex items-start gap-1.5 mt-2 pt-2 border-t border-stone-100">
          <span className="select-none mt-px flex-shrink-0 text-xs font-mono text-stone-300">└</span>
          <p className="text-xs leading-snug truncate text-stone-500">{currentSubtask.title}</p>
        </div>
      )}

      {/* Footer -- effort + countdown */}
      <div className="flex items-center justify-between mt-3 pt-3 border-t border-stone-100">
        <div className="flex items-center gap-1 text-stone-400">
          <HourglassIcon />
          <span className="text-xs font-medium">{formatMinutes(task.estimatedMinutes)}</span>
        </div>
        {task.deadline && <CountdownTimer deadline={task.deadline} />}
      </div>
    </div>
  );
}

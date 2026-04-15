import { cn, daysFromNow, formatMinutes, naturalDate } from '@/lib/utils';

import { BossIndicator } from '@/components/ui/BossIndicator';
import { Button } from '@/components/ui/Button';
import { CountdownTimer } from '@/components/ui/CountdownTimer';
import { Task } from '@/types';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';

// ─── Urgency classification ────────────────────────────────────────────────────

type AlertLevel = 'overdue-boss' | 'today-boss' | 'boss' | 'overdue' | 'normal';

function getAlertLevel(task: Task): AlertLevel {
  const isBoss = task.villainLevel === 'boss';
  const hasDeadline = Boolean(task.deadline);

  if (hasDeadline) {
    const days = daysFromNow(task.deadline!);
    if (isBoss && days < 0) return 'overdue-boss';
    if (isBoss && days === 0) return 'today-boss';
    if (days < 0 && task.priority <= 2) return 'overdue';
  }

  if (isBoss) return 'boss';
  return 'normal';
}

function getLabelText(level: AlertLevel, task: Task): string {
  if (level === 'overdue-boss' && task.deadline) {
    const days = Math.abs(daysFromNow(task.deadline));
    return `BOSS TASK · ${days} ${days === 1 ? 'DAY' : 'DAYS'} OVERDUE`;
  }
  if (level === 'today-boss') return 'BOSS TASK · DUE TODAY';
  if (level === 'boss') return 'BOSS TASK';
  if (level === 'overdue' && task.deadline) {
    const days = Math.abs(daysFromNow(task.deadline));
    return `CRITICAL · ${days} ${days === 1 ? 'DAY' : 'DAYS'} OVERDUE`;
  }
  return 'PRIORITY';
}

// ─── Component ────────────────────────────────────────────────────────────────

interface BossAlertCardProps {
  task: Task;
  onFocus?: () => void;
  onClick?: () => void;
}

export function BossAlertCard({ task, onFocus, onClick }: BossAlertCardProps) {
  const level = getAlertLevel(task);
  const isDark = level === 'overdue-boss' || level === 'today-boss' || level === 'boss';
  const isOverdue = level === 'overdue-boss' || level === 'overdue';

  const labelColor = (level === 'overdue-boss' || level === 'overdue') ? '#DC2626' : '#EA580C';
  const labelText = getLabelText(level, task);

  const currentSubtask = task.subtasks?.find(
    s => s.id === task.currentSubtaskId && s.status === 'active'
  );

  return (
    <div
      className={cn(
        'rounded-xl p-5 transition-colors cursor-pointer',
        isDark
          ? 'bg-[#111827] hover:bg-[#0f172a]'
          : 'bg-[#F9FAFB] border border-stone-200 hover:bg-white',
      )}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={event => {
        if ((event.key === 'Enter' || event.key === ' ') && onClick) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      {/* Top row: dynamic label left, source icon + context + duration right */}
      <div className="flex items-center justify-between mb-4">
        <p
          className="text-[10px] font-bold uppercase tracking-widest"
          style={{ fontFamily: 'Syne, ui-sans-serif', color: labelColor }}
        >
          {labelText}
        </p>
        <div className="flex items-center gap-2.5">
          <span className={cn('text-xs font-medium', isDark ? 'text-stone-400' : 'text-[#6B7280]')}>
            {task.jobContext.replace('_', ' ')}
          </span>
          <span
            className={cn('text-xs', isDark ? 'text-stone-400' : 'text-[#6B7280]')}
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {formatMinutes(task.estimatedMinutes)}
          </span>
          <TaskSourceIcon source={task.source} size={24} />
        </div>
      </div>

      {/* Task title */}
      <div className="flex items-start gap-2">
        <p
          className={cn(
            'flex-1 leading-snug',
            isDark ? 'text-white font-bold text-xl' : 'text-stone-900 font-semibold text-lg',
          )}
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {task.title}
        </p>
        {task.villainLevel === 'boss' && <BossIndicator className="flex-shrink-0 mt-1" />}
      </div>

      {/* Project indent */}
      {task.project && (
        <div className="flex items-center gap-1.5 mt-1">
          <span
            className={cn('select-none text-xs', isDark ? 'text-stone-600' : 'text-[#4B5563]')}
            style={{ fontFamily: 'monospace' }}
          >
            └
          </span>
          <p className={cn('text-xs truncate', isDark ? 'text-stone-400' : 'text-[#6B7280]')}>
            {task.project.title}
          </p>
        </div>
      )}

      {/* Overdue callout */}
      {isOverdue && task.deadline && (
        <p
          className={cn('mt-1.5', isDark ? 'text-red-400' : 'text-red-500')}
          style={{ fontFamily: 'Caveat, cursive', fontSize: '1rem' }}
        >
          {naturalDate(task.deadline)}
        </p>
      )}

      {/* Live countdown */}
      {task.deadline && (
        <div className={cn('pt-3 mt-3 border-t', isDark ? 'border-white/10' : 'border-stone-200')}>
          <CountdownTimer deadline={task.deadline} large />
        </div>
      )}

      {/* Current subtask */}
      {currentSubtask && (
        <div className={cn('flex items-start gap-2 pt-3 mt-3 border-t', isDark ? 'border-white/10' : 'border-stone-200')}>
          <span
            className={cn('select-none mt-px flex-shrink-0 text-xs', isDark ? 'text-stone-600' : 'text-[#4B5563]')}
            style={{ fontFamily: 'monospace' }}
          >
            └
          </span>
          <div className="flex-1">
            <p
              className={cn('text-sm leading-snug', isDark ? 'text-stone-300' : 'text-[#9CA3AF]')}
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {currentSubtask.title}
            </p>
            {currentSubtask.deadline && (
              <p
                className={cn(isDark ? 'text-stone-500' : 'text-[#6B7280]', 'mt-0.5')}
                style={{ fontFamily: 'Caveat, cursive', fontSize: '0.9rem' }}
              >
                {naturalDate(currentSubtask.deadline)} · {formatMinutes(currentSubtask.estimatedMinutes)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Progress bar */}
      <div className={cn('mt-4 h-[2px] w-full rounded-full overflow-hidden', isDark ? 'bg-white/10' : 'bg-stone-200')}>
        <div
          className={cn('h-full rounded-full transition-all duration-300', isDark ? 'bg-[#9CA3AF]' : 'bg-stone-400')}
          style={{ width: `${task.progress}%` }}
        />
      </div>

      <div className="mt-4">
        <Button
          variant={isDark ? 'light' : 'primary'}
          size="sm"
          onClick={event => {
            event.stopPropagation();
            onFocus?.();
          }}
          className="justify-center w-full font-semibold"
        >
          Attack this villain
        </Button>
      </div>
    </div>
  );
}

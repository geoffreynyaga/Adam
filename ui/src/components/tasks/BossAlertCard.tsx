import { cn } from '@/lib/utils';
import { daysFromNow, formatMinutes, naturalDate } from '@/lib/datetime';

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

// ─── Urgency dot ─────────────────────────────────────────────────────────────
// A small pulsing circle next to the label. Pulse speed increases with urgency.
// Inspired by Whoop's live-status indicators: a heartbeat-like rhythm, not color fills.

function UrgencyDot({ level }: { level: AlertLevel }) {
  const isOverdue = level === 'overdue-boss' || level === 'overdue';
  const isToday = level === 'today-boss';

  // Overdue: fast pulse. Today: slow pulse. Boss/normal: static dot.
  const animation = isOverdue
    ? 'animate-pulse'
    : isToday
      ? 'animate-[pulse_3s_ease-in-out_infinite]'
      : '';

  return (
    <span
      className={cn(
        'inline-block w-2 h-2 rounded-full',
        isOverdue ? 'bg-stone-900' : isToday ? 'bg-stone-700' : 'bg-stone-400',
        animation,
      )}
    />
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

interface BossAlertCardProps {
  task: Task;
  onFocus?: () => void;
  onClick?: () => void;
}

export function BossAlertCard({ task, onFocus, onClick }: BossAlertCardProps) {
  const level = getAlertLevel(task);
  const isUrgent = level === 'overdue-boss' || level === 'today-boss' || level === 'boss';
  const isOverdue = level === 'overdue-boss' || level === 'overdue';

  const labelText = getLabelText(level, task);

  const currentSubtask = task.subtasks?.find(
    s => s.id === task.currentSubtaskId && s.status === 'active'
  );

  // Urgency is communicated through typography weight and the pulsing dot,
  // not through background color changes. Card stays white/neutral always.
  // Overdue tasks get: bolder title, tighter tracking on label, darker label text.
  const labelWeight = isOverdue ? 'font-semibold' : 'font-medium';
  const labelColor = isOverdue ? 'text-stone-900' : isUrgent ? 'text-stone-700' : 'text-stone-500';

  return (
    <div
      className="rounded-xl bg-white border border-stone-200 p-5 transition-colors cursor-pointer hover:bg-stone-50"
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
      {/* Top row: dot + label left, meta right */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <UrgencyDot level={level} />
          <p
            className={cn('text-[10px] uppercase tracking-widest', labelWeight, labelColor)}
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
          >
            {labelText}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium text-stone-400">
            {task.jobContext.replace('_', ' ')}
          </span>
          <span
            className="text-xs text-stone-400"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {formatMinutes(task.estimatedMinutes)}
          </span>
          <TaskSourceIcon source={task.source} size={24} />
        </div>
      </div>

      {/* Task title -- urgency increases weight and size */}
      <div className="flex items-start gap-2">
        <p
          className={cn(
            'flex-1 leading-snug text-stone-900',
            isOverdue ? 'font-semibold text-xl' : isUrgent ? 'font-semibold text-lg' : 'font-semibold text-lg',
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
            className="select-none text-xs text-stone-400"
            style={{ fontFamily: 'monospace' }}
          >
            └
          </span>
          <p className="text-xs truncate text-stone-400">{task.project.title}</p>
        </div>
      )}

      {/* Overdue callout -- handwritten date, uses stone tones not rose */}
      {isOverdue && task.deadline && (
        <p
          className="mt-1.5 text-stone-600"
          style={{ fontFamily: 'Caveat, cursive', fontSize: '1rem' }}
        >
          {naturalDate(task.deadline)}
        </p>
      )}

      {/* Live countdown */}
      {task.deadline && (
        <div className="pt-3 mt-3 border-t border-stone-200">
          <CountdownTimer deadline={task.deadline} large />
        </div>
      )}

      {/* Current subtask */}
      {currentSubtask && (
        <div className="flex items-start gap-2 pt-3 mt-3 border-t border-stone-200">
          <span
            className="select-none mt-px flex-shrink-0 text-xs text-stone-400"
            style={{ fontFamily: 'monospace' }}
          >
            └
          </span>
          <div className="flex-1">
            <p
              className="text-sm leading-snug text-stone-500"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {currentSubtask.title}
            </p>
            {currentSubtask.deadline && (
              <p
                className="mt-0.5 text-stone-400"
                style={{ fontFamily: 'Caveat, cursive', fontSize: '0.9rem' }}
              >
                {naturalDate(currentSubtask.deadline)} · {formatMinutes(currentSubtask.estimatedMinutes)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Progress bar -- always stone-toned */}
      <div className="mt-4 h-[2px] w-full rounded-full overflow-hidden bg-stone-200">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            isOverdue ? 'bg-stone-800' : isUrgent ? 'bg-stone-600' : 'bg-stone-400',
          )}
          style={{ width: `${task.progress}%` }}
        />
      </div>

      <div className="mt-4">
        <Button
          variant="primary"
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

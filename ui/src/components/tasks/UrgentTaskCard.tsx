import { SubTask, Task, UrgencyLevel } from '@/types';
import { cn, daysFromNow, formatMinutes, getUrgencyLevel } from '@/lib/utils';

import { BossIndicator } from '@/components/ui/BossIndicator';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';
import { CountdownTimer } from '@/components/ui/CountdownTimer';

// ─── Hand-drawn urgency badge ─────────────────────────────────────────────────

function UrgencyBadge({ label, color, dim }: { label: string; color: string; dim?: boolean }) {
  return (
    <div className="inline-block relative px-3 py-[3px]" style={{ opacity: dim ? 0.75 : 1 }}>
      <svg
        className="absolute inset-0 w-full h-full overflow-visible"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M3 3 C28 1, 72 2, 97 3 C98 7, 98 13, 97 17 C72 19, 28 18, 3 17 C2 13, 2 7, 3 3Z"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="text-[10px] font-bold tracking-widest relative leading-none"
        style={{ fontFamily: 'Syne, ui-sans-serif', color }}
      >
        {label}
      </span>
    </div>
  );
}

// ─── Urgency metadata ─────────────────────────────────────────────────────────

interface UrgencyMeta {
  labelText: string;
  labelColor: string;
}

function getMeta(urgency: UrgencyLevel, deadline?: string): UrgencyMeta {
  const days = deadline ? daysFromNow(deadline) : 0;
  const absDays = Math.abs(days);

  switch (urgency) {
    case 'critical':
    case 'overdue':
      return {
        labelText:  `OVERDUE · ${absDays} ${absDays === 1 ? 'DAY' : 'DAYS'}`,
        labelColor: '#DC2626',
      };
    case 'due-today':
      return { labelText: 'DUE TODAY', labelColor: '#EA580C' };
    case 'urgent':
      return { labelText: 'TOMORROW',  labelColor: '#EA580C' };
    default:
      return { labelText: '', labelColor: '' };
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

// ─── Subtask row ──────────────────────────────────────────────────────────────

function SubTaskRow({ subtask }: { subtask: SubTask }) {
  return (
    <div className="flex items-start gap-1.5 mt-2 pt-2 border-t border-stone-100">
      <span className="text-stone-300 select-none mt-px flex-shrink-0 text-xs" style={{ fontFamily: 'monospace' }}>
        └
      </span>
      <p className="text-xs text-stone-500 leading-snug truncate">{subtask.title}</p>
    </div>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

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
        isCritical
          ? 'bg-[#111827] border-transparent shadow-md'
          : isHero
            ? 'bg-slate-100 border-slate-300 shadow-sm'
            : 'bg-white border-stone-200 shadow-sm',
        isLarge ? 'p-7' : 'p-5',
      )}
    >
      {/* Row 1 — source icon + urgency badge + job context */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <TaskSourceIcon source={task.source} size={isLarge ? 22 : 18} />
          {meta.labelText && <UrgencyBadge label={meta.labelText} color={meta.labelColor} dim={isCritical} />}
          {isBoss && <BossIndicator />}
        </div>
        <span className={cn('text-[11px]', isCritical ? 'text-stone-300' : 'text-stone-400')}>
          {task.jobContext.replace('_', ' ')}
        </span>
      </div>

      <p
        className={cn(
          'leading-snug',
          isLarge
            ? isCritical
              ? 'text-xl font-bold text-white'
              : 'text-lg font-bold text-stone-900'
            : isCritical
              ? 'text-sm font-semibold text-stone-100'
              : 'text-sm font-semibold text-stone-900',
        )}
      >
        {task.title}
      </p>

      {/* Project — zsh-style indent under title */}
      {task.project && (
        <div className="flex items-center gap-1.5 mt-1">
          <span className={cn('select-none text-xs font-mono', isCritical ? 'text-stone-600' : 'text-stone-300')}>└</span>
          <p className={cn('text-xs truncate', isCritical ? 'text-stone-400' : 'text-stone-400')}>{task.project.title}</p>
        </div>
      )}

      {/* Active subtask */}
      {currentSubtask && (
        <div className={cn(
          'flex items-start gap-1.5 mt-2 pt-2 border-t',
          isCritical ? 'border-stone-700' : 'border-stone-100',
        )}>
          <span className={cn('select-none mt-px flex-shrink-0 text-xs font-mono', isCritical ? 'text-stone-600' : 'text-stone-300')}>└</span>
          <p className={cn('text-xs leading-snug truncate', isCritical ? 'text-stone-300' : 'text-stone-500')}>{currentSubtask.title}</p>
        </div>
      )}

      {/* Footer — effort + countdown */}
      <div className={cn(
        'flex items-center justify-between mt-3 pt-3 border-t',
        isCritical ? 'border-stone-700' : 'border-stone-100',
      )}>
        <div className={cn('flex items-center gap-1', isCritical ? 'text-stone-500' : 'text-stone-400')}>
          <HourglassIcon />
          <span className="text-xs font-medium">{formatMinutes(task.estimatedMinutes)}</span>
        </div>
        {task.deadline && <CountdownTimer deadline={task.deadline} />}
      </div>
    </div>
  );
}

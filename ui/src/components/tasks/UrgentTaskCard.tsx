import { SubTask, Task, UrgencyLevel } from '@/types';
import { cn, daysFromNow, formatMinutes, getUrgencyLevel, jobContextLabel } from '@/lib/utils';

import { BossIndicator } from '@/components/ui/BossIndicator';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';
import { CountdownTimer } from '@/components/ui/CountdownTimer';

// ─── Hand-drawn urgency badge ─────────────────────────────────────────────────

function UrgencyBadge({ label, color }: { label: string; color: string }) {
  return (
    <div className="inline-block relative px-3 py-[3px]">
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
  onClick?: () => void;
}

export function UrgentTaskCard({ task, onClick }: UrgentTaskCardProps) {
  const urgency = getUrgencyLevel(task.deadline);
  const meta    = getMeta(urgency, task.deadline);
  const isBoss  = task.villainLevel === 'boss';

  const currentSubtask = task.subtasks?.find(
    s => s.id === task.currentSubtaskId && s.status === 'active'
  );

  return (
    <div
      onClick={onClick}
      className="relative bg-white rounded-lg border border-stone-200 cursor-pointer hover:shadow-sm transition-shadow flex items-stretch"
    >
      {/* ── Source icon column ─────────────────────────────────────── */}
      <div className="flex-shrink-0 w-11 flex items-start justify-center pt-3 pl-0.5">
        <TaskSourceIcon source={task.source} size={26} />
      </div>

      {/* ── Main content ───────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 pr-3.5 py-3 flex flex-col">

        {/* Row 1 — urgency badge (left) + job context (right) */}
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            {meta.labelText && <UrgencyBadge label={meta.labelText} color={meta.labelColor} />}
            {isBoss && <BossIndicator />}
          </div>
          <span className="text-[11px] text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {jobContextLabel(task.jobContext)}
          </span>
        </div>

        {/* Row 2 — title */}
        <p
          className={cn(
            'text-stone-900 leading-snug flex-1',
            isBoss ? 'font-bold text-[15px]' : 'font-semibold text-sm',
          )}
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {task.title}
        </p>

        {/* Row 3 — active subtask (if any) */}
        {currentSubtask && <SubTaskRow subtask={currentSubtask} />}

        {/* Row 4 — effort (left) + live countdown (right) */}
        <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-stone-100">
          <div className="flex items-center gap-1 text-stone-400">
            <HourglassIcon />
            <span className="text-xs font-medium" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {formatMinutes(task.estimatedMinutes)}
            </span>
          </div>
          {task.deadline && <CountdownTimer deadline={task.deadline} />}
        </div>
      </div>
    </div>
  );
}

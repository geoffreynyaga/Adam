import { Task, UrgencyLevel } from '@/types';
import { cn } from '@/lib/utils';
import { daysFromNow, formatMinutes } from '@/lib/datetime';
import { Priority, getShirtSize, getThemeTier } from '@/lib/taskThemes';
import { getUrgencyLevel } from '@/lib/urgency';

import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';

// ─── Context palette ─────────────────────────────────────────────────────────
// 2px top accent line + ctx-tinted text label. Never a left border, never a
// tinted card background.

const CTX_COLOR: Record<string, string> = {
  canonical: '#E8540D',
  precision_drones: '#6E66C9',
  personal: '#5A8A6E',
};

function ctxColor(slug?: string): string {
  return (slug && CTX_COLOR[slug]) || '#8A8499';
}

// ─── Lateness label ──────────────────────────────────────────────────────────

function getLateLabel(urgency: UrgencyLevel, deadline?: string): string {
  if (!deadline) return '';
  const days = daysFromNow(deadline);
  const abs = Math.abs(days);
  switch (urgency) {
    case 'critical':
    case 'overdue':
      return `overdue · ${abs}d`;
    case 'due-today':
      return 'due today';
    case 'urgent':
      return 'tomorrow';
    default:
      return '';
  }
}

function formatDeadline(deadline?: string): string {
  if (!deadline) return '';
  const days = daysFromNow(deadline);
  if (days < 0) return `+ ${Math.abs(days)}d`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return `in ${days}d`;
  return `in ${days}d`;
}

// ─── Card ────────────────────────────────────────────────────────────────────

interface UrgentTaskCardProps {
  task: Task;
  size?: 'normal' | 'large';
  rotation?: string;
  isHero?: boolean;
  onClick?: () => void;
}

export function UrgentTaskCard({ task, size = 'normal', rotation, onClick }: UrgentTaskCardProps) {
  const urgency = getUrgencyLevel(task.deadline);
  const lateLabel = getLateLabel(urgency, task.deadline);
  const isOverdue = urgency === 'critical' || urgency === 'overdue';
  const isLarge = size === 'large';

  const currentSubtask = task.subtasks?.find(
    (s) => s.id === task.currentSubtaskId && s.status === 'active',
  );

  const tilt = rotation ?? (isLarge ? '-rotate-1' : 'rotate-1');
  const accent = ctxColor(task.jobContext);
  const ctxLabel = task.jobContext.replace('_', ' ');

  return (
    <div
      onClick={onClick}
      className={cn(
        'card-frost relative cursor-pointer transition-all duration-300 group flex flex-col gap-1.5 sm:gap-2.5 overflow-hidden',
        'hover:rotate-0 hover:-translate-y-1 hover:shadow-[0_18px_30px_-20px_rgba(42,36,64,.18)] hover:bg-white/80',
        tilt,
        isLarge ? 'p-3 sm:p-5 sm:min-h-[180px]' : 'p-3 sm:p-4 sm:min-h-[160px]',
      )}
      style={{ borderRadius: 16 }}
    >
      {/* Top accent line — ctx color, opacity .6 */}
      <span
        aria-hidden="true"
        className="absolute left-0 right-0 top-0 h-[2px] pointer-events-none"
        style={{ background: accent, opacity: 0.6 }}
      />

      {/* Priority dot top-right */}
      {task.priority >= 4 && (
        <span
          aria-hidden="true"
          className="absolute top-3.5 right-3.5 w-2 h-2 rounded-full"
          style={{ background: task.priority >= 5 ? '#DC2626' : '#D97706' }}
        />
      )}

      {/* Eyebrow row */}
      {(() => {
        const tier = getThemeTier(task.priority as Priority);
        const TierIcon = tier.Icon;
        return (
          <div
            className="flex items-center gap-2 text-[10.5px] uppercase tracking-[.1em] text-mute font-medium"
            style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
          >
            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-[4px] bg-ink/[0.06] text-ink-2 flex-shrink-0">
              <TaskSourceIcon source={task.source} size={9} />
            </span>
            <span className="inline-flex items-center gap-1">
              <TierIcon size={10} aria-hidden="true" />
              {tier.shortLabel}
            </span>
            {lateLabel && (
              <>
                <span className="w-1 h-1 rounded-full bg-current opacity-60" />
                <span style={{ color: isOverdue ? '#DC2626' : 'inherit' }}>{lateLabel}</span>
              </>
            )}
            <span className="w-1 h-1 rounded-full bg-current opacity-60" />
            <span style={{ color: accent }}>{ctxLabel}</span>
          </div>
        );
      })()}

      {/* Title — when next_action is set, original title shows dim above and the
          action becomes the bold primary line. Empty next_action falls back to
          title-as-primary so legacy tasks render unchanged. */}
      {task.nextAction && task.nextAction !== task.title && (
        <p
          className="m-0 leading-[1.2] text-ink-2/55 truncate"
          style={{
            fontFamily: 'Geist, ui-sans-serif',
            fontSize: 11.5,
            letterSpacing: '-0.005em',
          }}
        >
          {task.title}
        </p>
      )}
      <h4
        className="m-0 leading-[1.35] text-ink"
        style={{
          fontFamily: 'Geist, ui-sans-serif',
          fontWeight: task.priority >= 5 ? 600 : 500,
          fontSize: isLarge ? 18 : 15.5,
          letterSpacing: '-0.005em',
        }}
      >
        {task.nextAction || task.title}
      </h4>

      {/* Project / subtask sub-line, kept low-key */}
      {task.project && (
        <p className="text-[12px] text-ink-2/60 truncate">
          <span className="font-mono mr-1.5 opacity-60">└</span>
          {task.project.title}
        </p>
      )}
      {currentSubtask && (
        <p className="text-[12px] text-ink-2/60 truncate">
          <span className="font-mono mr-1.5 opacity-60">→</span>
          {currentSubtask.title}
        </p>
      )}

      {/* Footer: estimate pill + shirt size + deadline */}
      <div className="flex items-center gap-2 mt-auto pt-1 flex-wrap">
        <span
          className="px-2 py-0.5 rounded-full text-[10px] tracking-[.04em] font-medium text-ink-2 bg-ink/[0.05]"
          style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
        >
          {formatMinutes(task.estimatedMinutes)}
        </span>
        {(() => {
          const shirt = getShirtSize(task.estimatedMinutes);
          if (!shirt) return null;
          return (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] tracking-[.04em] font-medium text-ink-2 bg-ink/[0.05]"
              style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
            >
              {shirt}
            </span>
          );
        })()}
        {task.deadline && (
          <span
            className="ml-auto text-[11px] tracking-[.04em] font-medium"
            style={{
              fontFamily: 'JetBrains Mono, ui-monospace, monospace',
              color: isOverdue ? '#DC2626' : '#E8540D',
            }}
          >
            {formatDeadline(task.deadline)}
          </span>
        )}
      </div>
    </div>
  );
}

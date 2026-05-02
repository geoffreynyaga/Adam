import { daysFromNow, formatMinutes } from '@/lib/datetime';

import { BossIndicator } from '@/components/ui/BossIndicator';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Task } from '@/types';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';

/** Returns "+2d 3h 15m" (overdue) or "2d 3h 15m" (remaining). */
function preciseCountdown(deadline: string): { label: string; overdue: boolean } {
  const diffMs = new Date(deadline).getTime() - Date.now();
  const overdue = diffMs < 0;
  const abs = Math.abs(diffMs);
  const totalMins = Math.floor(abs / 60_000);
  const d = Math.floor(totalMins / 1440);
  const h = Math.floor((totalMins % 1440) / 60);
  const m = totalMins % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 || parts.length === 0) parts.push(`${m}m`);
  return { label: overdue ? `+${parts.join(' ')}` : parts.join(' '), overdue };
}

/** Inline hourglass icon — communicates "work needed", not elapsed time. */
function HourglassIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      width="11"
      height="13"
      viewBox="0 0 11 13"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M1 1h9M1 12h9M2.5 1v2.5C2.5 5 5.5 6.5 5.5 6.5S8.5 5 8.5 3.5V1M2.5 12V9.5C2.5 8 5.5 6.5 5.5 6.5S8.5 8 8.5 9.5V12"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface VillainCardProps {
  task: Task;
  /** Renders as the dark full-width boss card — use for the single most critical task */
  featured?: boolean;
  onClick: () => void;
}

interface UrgencyMeta {
  label: string | null;
  isOverdue: boolean;
  isCritical: boolean;
}

/**
 * Hand-drawn SVG border badge — the only allowed badge style per design spec.
 * No tinted background, no rounded pill.
 */
function HandDrawnBadge({ label }: { label: string }) {
  return (
    <div className="inline-block relative px-4 py-1.5">
      <svg
        className="absolute inset-0 w-full h-full overflow-visible"
        viewBox="0 0 120 24"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 3 C40 1, 80 1, 117 3 C119 9, 119 16, 117 21 C80 23, 40 23, 3 21 C1 16, 1 9, 3 3Z"
          stroke="#EA580C"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[9px] font-bold uppercase tracking-widest text-[#EA580C] relative whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

function getUrgencyMeta(deadline?: string): UrgencyMeta {
  const days = deadline ? daysFromNow(deadline) : null;
  const label =
    days === null
      ? null
      : days < 0
      ? `${Math.abs(days)}d overdue`
      : days === 0
      ? 'Due today'
      : days === 1
      ? 'Due tomorrow'
      : null;

  return {
    label,
    isOverdue: days !== null && days < 0,
    isCritical: days !== null && days < -3,
  };
}

function TaskMetaRow({ task, dark }: { task: Task; dark: boolean }) {
  const contextClass = dark ? 'text-[#6B7280] text-[11px] uppercase tracking-wider' : 'text-xs text-[#9CA3AF] font-medium';

  return (
    <div className="flex items-center gap-2 flex-wrap mt-3 mb-3">
      <span className={contextClass}>{task.jobContext.replace('_', ' ')}</span>
      {dark && (
        <>
          <span className="text-[#4B5563] text-[11px]">·</span>
          <span className="text-[#6B7280] text-[11px]">P{task.priority}</span>
        </>
      )}
    </div>
  );
}

function TimeRow({
  estimatedMinutes,
  countdown,
  dark,
  critical,
}: {
  estimatedMinutes: number;
  countdown: { label: string; overdue: boolean } | null;
  dark: boolean;
  critical?: boolean;
}) {
  const borderClass = dark ? 'border-[#1F2937]' : 'border-stone-100';
  const iconClass = dark ? 'text-[#4B5563]' : 'text-[#D1D5DB]';
  const textClass = dark ? 'text-[#6B7280]' : 'text-[#9CA3AF]';
  const countdownClass = dark
    ? countdown?.overdue
      ? 'text-[#EA580C]'
      : 'text-[#6B7280]'
    : countdown?.overdue
    ? critical
      ? 'text-[#DC2626]'
      : 'text-[#D97706]'
    : 'text-[#9CA3AF]';

  return (
    <div className={`mt-3 pt-3 border-t ${borderClass} flex items-center justify-between`}>
      <div className="flex items-center gap-1.5">
        <HourglassIcon className={iconClass} />
        <span className={`${textClass} text-[11px]`}>{formatMinutes(estimatedMinutes)}</span>
      </div>
      {countdown && (
        <span className={`text-[11px] font-bold tabular-nums ${countdownClass}`}>
          {countdown.label}
        </span>
      )}
    </div>
  );
}

function FeaturedVillainCard({
  task,
  urgencyLabel,
  countdown,
  onClick,
}: {
  task: Task;
  urgencyLabel: string | null;
  countdown: { label: string; overdue: boolean } | null;
  onClick: () => void;
}) {
  const isBoss = task.villainLevel === 'boss';
  return (
    <div
      onClick={onClick}
      className="bg-[#111827] rounded-xl p-6 cursor-pointer transition-all hover:shadow-xl group"
    >
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <TaskSourceIcon source={task.source} size={20} />
          {isBoss && <BossIndicator />}
        </div>
        {urgencyLabel && <HandDrawnBadge label={urgencyLabel} />}
      </div>

      <p className="text-white font-bold text-xl leading-snug group-hover:text-[#EA580C] transition-colors duration-200">
        {task.title}
      </p>

      {task.project ? (
        <div className="flex items-center gap-1.5 mt-1 mb-5">
          <span className="text-[#4B5563] select-none text-xs font-mono">└</span>
          <p className="text-xs text-[#6B7280] truncate">{task.project.title}</p>
        </div>
      ) : (
        <div className="mb-5" />
      )}

      <TaskMetaRow task={task} dark />
      <ProgressBar value={task.progress} />
      <TimeRow estimatedMinutes={task.estimatedMinutes} countdown={countdown} dark />
    </div>
  );
}

function StandardVillainCard({
  task,
  urgency,
  countdown,
  onClick,
}: {
  task: Task;
  urgency: UrgencyMeta;
  countdown: { label: string; overdue: boolean } | null;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-4 cursor-pointer hover:shadow-sm hover:border-[#D1D5DB] transition-all flex flex-col"
    >
      <div className="flex items-center justify-between mb-3">
        <TaskSourceIcon source={task.source} size={18} />
        {urgency.label && (
          <span
            className={`text-[10px] font-bold uppercase tracking-wider ${
              urgency.isCritical ? 'text-[#DC2626]' : 'text-[#D97706]'
            }`}
          >
            {urgency.label}
          </span>
        )}
      </div>

      <p
        className={`text-sm leading-snug ${
          urgency.isOverdue ? 'font-bold text-[#111827]' : 'font-medium text-[#374151]'
        }`}
      >
        {task.title}
      </p>

      {task.project && (
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-[#D1D5DB] select-none text-xs font-mono">└</span>
          <p className="text-xs text-[#9CA3AF] truncate">{task.project.title}</p>
        </div>
      )}

      <TaskMetaRow task={task} dark={false} />
      <ProgressBar value={task.progress} />
      <TimeRow
        estimatedMinutes={task.estimatedMinutes}
        countdown={countdown}
        dark={false}
        critical={urgency.isCritical}
      />
    </div>
  );
}

export function VillainCard({ task, featured = false, onClick }: VillainCardProps) {
  const urgency = getUrgencyMeta(task.deadline);
  const countdown = task.deadline ? preciseCountdown(task.deadline) : null;

  if (featured) {
    return (
      <FeaturedVillainCard
        task={task}
        urgencyLabel={urgency.label}
        countdown={countdown}
        onClick={onClick}
      />
    );
  }

  return (
    <StandardVillainCard
      task={task}
      urgency={urgency}
      countdown={countdown}
      onClick={onClick}
    />
  );
}

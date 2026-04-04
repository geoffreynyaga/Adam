import { formatMinutes, getUrgencyLevel, naturalDate } from '@/lib/utils';

import { BossIndicator } from '@/components/ui/BossIndicator';
import { Button } from '@/components/ui/Button';
import { JobContextLabel } from '@/components/ui/JobContextLabel';
import { Task } from '@/types';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';
import { CountdownTimer } from '@/components/ui/CountdownTimer';

interface NowCardProps {
  task: Task;
  onFocus?: () => void;
}

export function NowCard({ task, onFocus }: NowCardProps) {
  const isBoss = task.villainLevel === 'boss';
  const urgency = getUrgencyLevel(task.deadline);
  const isOverdue = urgency === 'critical' || urgency === 'overdue';

  const currentSubtask = task.subtasks?.find(
    s => s.id === task.currentSubtaskId && s.status === 'active'
  );

  return (
    <div className="bg-[#111827] rounded-xl p-5">

      {/* Top row: FOCUS NOW left, source icon + context + duration right */}
      <div className="flex items-center justify-between mb-4">
        <p
          className="text-[10px] font-bold uppercase tracking-widest text-[#EA580C]"
          style={{ fontFamily: 'Syne, ui-sans-serif' }}
        >
          Focus now
        </p>
        <div className="flex items-center gap-2.5">
          <JobContextLabel context={task.jobContext} className="text-[#6B7280]" />
          <span className="text-xs text-[#6B7280]" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {formatMinutes(task.estimatedMinutes)}
          </span>
          <TaskSourceIcon source={task.source} size={24} />
        </div>
      </div>

      {/* Task title */}
      <div className="flex items-start gap-2">
        <p
          className="text-white leading-snug flex-1 font-semibold text-base"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {task.title}
        </p>
        {isBoss && <BossIndicator className="mt-1 flex-shrink-0" />}
      </div>

      {/* Project — zsh-style indent under title */}
      {task.project && (
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-[#4B5563] select-none text-xs" style={{ fontFamily: 'monospace' }}>└</span>
          <p className="text-xs text-[#6B7280] truncate" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {task.project.title}
          </p>
        </div>
      )}

      {/* Overdue callout */}
      {isOverdue && task.deadline && (
        <p
          className="mt-1.5 text-red-400"
          style={{ fontFamily: 'Caveat, cursive', fontSize: '1rem' }}
        >
          {naturalDate(task.deadline)}
        </p>
      )}

      {/* Live countdown — ticking every second */}
      {task.deadline && (
        <div className="mt-3 pt-3 border-t border-white/10">
          <CountdownTimer deadline={task.deadline} large />
        </div>
      )}

      {/* Current subtask */}
      {currentSubtask && (
        <div className="flex items-start gap-2 mt-3 pt-3 border-t border-white/10">
          <span
            className="text-[#4B5563] select-none mt-px flex-shrink-0 text-xs"
            style={{ fontFamily: 'monospace' }}
          >
            └
          </span>
          <div className="flex-1">
            <p className="text-sm text-[#9CA3AF] leading-snug" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {currentSubtask.title}
            </p>
            {currentSubtask.deadline && (
              <p
                className="text-[#6B7280] mt-0.5"
                style={{ fontFamily: 'Caveat, cursive', fontSize: '0.9rem' }}
              >
                {naturalDate(currentSubtask.deadline)} · {formatMinutes(currentSubtask.estimatedMinutes)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Progress — thin white/gray track on dark */}
      <div className="mt-4 h-[2px] w-full bg-white/10 rounded-full overflow-hidden">
        <div
          className="h-full bg-[#9CA3AF] rounded-full transition-all duration-300"
          style={{ width: `${task.progress}%` }}
        />
      </div>

      <div className="mt-4">
        <Button variant="light" size="sm" onClick={onFocus} className="w-full justify-center font-semibold">
          Start focus session
        </Button>
      </div>
    </div>
  );
}

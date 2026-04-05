import { BossIndicator } from '@/components/ui/BossIndicator';
import { DeadlineLabel } from '@/components/ui/DeadlineLabel';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Task } from '@/types';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';
import { formatMinutes } from '@/lib/utils';

interface TaskCardProps {
  task: Task;
  onClick?: () => void;
}

export function TaskCard({ task, onClick }: TaskCardProps) {
  const isBoss = task.villainLevel === 'boss';
  const collaborators = task.collaborators ?? [];

  return (
    <div
      onClick={onClick}
      className="bg-white border border-stone-200 rounded-lg p-3.5 cursor-pointer hover:border-stone-300 hover:shadow-sm transition-all flex flex-col gap-2"
    >
      {/* Title */}
      <p className={`text-sm text-stone-900 leading-snug ${isBoss ? 'font-bold' : 'font-medium'}`}>
        {task.title}
      </p>

      {/* Project — only rendered when present, no gap when absent */}
      {task.project && (
        <div className="flex items-center gap-1">
          <span className="font-mono text-xs select-none text-stone-300">└</span>
          <p className="text-xs truncate text-stone-400">{task.project.title}</p>
        </div>
      )}

      {/* Collaborator handles */}
      {collaborators.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {collaborators.slice(0, 3).map(c => (
            <span
              key={c.id}
              className="text-[10px] font-medium text-stone-500 bg-stone-100 rounded px-1.5 py-0.5"
            >
              @{c.handle}
            </span>
          ))}
          {collaborators.length > 3 && (
            <span className="text-[10px] text-stone-400 self-center">+{collaborators.length - 3}</span>
          )}
        </div>
      )}

      {/* Spacer pushes footer to bottom */}
      <div className="flex-1" />

      {/* Progress */}
      <ProgressBar value={task.progress} />

      {/* Footer: deadline + est. time on left, source + priority + boss on right */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {task.deadline && <DeadlineLabel deadline={task.deadline} />}
          <span className="text-[10px] text-stone-400">{formatMinutes(task.estimatedMinutes)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {isBoss && <BossIndicator />}
          <TaskSourceIcon source={task.source} size={14} />
          <span className="text-[10px] text-stone-400 font-semibold">P{task.priority}</span>
        </div>
      </div>
    </div>
  );
}

import { BossIndicator } from '@/components/ui/BossIndicator';
import { DeadlineLabel } from '@/components/ui/DeadlineLabel';
import { JobContextLabel } from '@/components/ui/JobContextLabel';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TagPill } from '@/components/ui/TagPill';
import { Task } from '@/types';
import { TaskSourceIcon } from '@/components/ui/TaskSourceIcon';
import { formatMinutes } from '@/lib/utils';

interface TaskCardProps {
  task: Task;
  onClick?: () => void;
}

export function TaskCard({ task, onClick }: TaskCardProps) {
  const isBoss = task.villainLevel === 'boss';

  return (
    <div
      onClick={onClick}
      className="bg-white border border-stone-200 rounded-lg p-3.5 cursor-pointer hover:border-stone-300 hover:shadow-sm transition-all flex flex-col"
    >
      {/* Top row: source icon + priority */}
      <div className="flex items-center justify-between mb-2">
        <TaskSourceIcon source={task.source} size={22} />
        <div className="flex items-center gap-1.5">
          {isBoss && <BossIndicator />}
          <span className="text-[10px] text-stone-400 font-semibold">P{task.priority}</span>
        </div>
      </div>

      {/* Title */}
      <p className={`text-sm text-stone-900 leading-snug ${isBoss ? 'font-bold' : 'font-medium'}`}>
        {task.title}
      </p>

      {/* Project */}
      {task.project && (
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-stone-300 select-none text-xs font-mono">└</span>
          <p className="text-xs text-stone-400 truncate">{task.project.title}</p>
        </div>
      )}

      {/* Metadata */}
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <JobContextLabel context={task.jobContext} />
        {task.deadline && <DeadlineLabel deadline={task.deadline} />}
        <span className="text-xs text-stone-400">{formatMinutes(task.estimatedMinutes)}</span>
      </div>

      {/* Tags — max 2 to keep card compact */}
      {task.tags.length > 0 && (
        <div className="flex gap-1 mt-2 flex-wrap">
          {task.tags.slice(0, 2).map(tag => (
            <TagPill key={tag} label={tag} />
          ))}
          {task.tags.length > 2 && (
            <span className="text-[10px] text-stone-400 self-center">+{task.tags.length - 2}</span>
          )}
        </div>
      )}

      <div className="mt-3">
        <ProgressBar value={task.progress} />
      </div>
    </div>
  );
}

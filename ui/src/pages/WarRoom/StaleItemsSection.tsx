import { StaleItemRow } from '@/components/tasks/StaleItemRow';
import type { Task } from '@/types';

interface StaleItemsSectionProps {
  tasks: Task[];
  onTaskClick?: (task: Task) => void;
}

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export function StaleItemsSection({ tasks, onTaskClick }: StaleItemsSectionProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">

          <p
            className="text-[10px] font-bold uppercase tracking-widest text-[#D97706]"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
          >
            Going stale
          </p>
          {tasks.length > 0 && (
            <span className="text-[10px] font-bold text-[#D97706] bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
              {tasks.length}
            </span>
          )}
        </div>
      </div>

      {tasks.length === 0 ? (
        <p className="text-xs text-stone-400">Nothing going stale. Good.</p>
      ) : (
        <div className="space-y-2">
          {tasks.map(task => (
            <StaleItemRow
              key={task.id}
              onClick={() => onTaskClick?.(task)}
              item={{
                taskId: task.id,
                title: task.title,
                jobContext: task.jobContext,
                daysSinceTouch: daysSince(task.createdAt),
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

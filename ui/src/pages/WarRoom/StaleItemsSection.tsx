import type { Task } from '@/types';

interface StaleItemsSectionProps {
  tasks: Task[];
  onTaskClick?: (task: Task) => void;
}

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export function StaleItemsSection({ tasks, onTaskClick }: StaleItemsSectionProps) {
  if (!tasks.length) return null;

  return (
    <section>
      <h2 className="mb-3 text-[13px] font-medium text-ink-2">Set aside</h2>

      {tasks.map((task) => {
        const days = daysSince(task.createdAt);
        return (
          <button
            key={task.id}
            type="button"
            onClick={() => onTaskClick?.(task)}
            className="group grid w-full grid-cols-[1fr_auto] items-baseline gap-x-5 border-t border-rule py-3 text-left transition-colors duration-150 hover:border-rule-2"
          >
            <span className="min-w-0 truncate text-[15px] text-ink-2 transition-colors duration-150 group-hover:text-sumi">
              {task.title}
            </span>
            <span className="measure text-[13px] text-mute">
              {days === 1 ? '1 day old' : `${days} days old`}
            </span>
          </button>
        );
      })}
    </section>
  );
}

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
    <section
      className="mt-8 px-5 py-5 md:px-6 md:py-5 border rounded-[20px] backdrop-blur-[10px]"
      style={{
        background: 'linear-gradient(180deg, rgba(229,237,223,.65), rgba(229,237,223,.85))',
        borderColor: 'rgba(90,138,110,.18)',
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <h3
          className="m-0 text-[#3F5944]"
          style={{
            fontFamily: 'Fraunces, ui-serif',
            fontWeight: 300,
            fontSize: 24,
            fontVariationSettings: '"opsz" 144, "SOFT" 80',
          }}
        >
          Going{' '}
          <em className="not-italic" style={{ fontStyle: 'italic', color: '#5A8A6E', fontWeight: 400 }}>
            stale
          </em>
          .{' '}
          {tasks.length > 0 && (
            <span
              className="ml-2 inline-block text-[#5A8A6E]"
              style={{
                fontFamily: 'Caveat, cursive',
                fontSize: 18,
                fontWeight: 500,
                transform: 'rotate(-1deg)',
              }}
            >
              they want a verdict
            </span>
          )}
        </h3>
        {tasks.length > 0 && (
          <span
            className="text-[11px] tracking-[.1em] text-[#5A8A6E] font-medium"
            style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
          >
            {tasks.length} {tasks.length === 1 ? 'ITEM' : 'ITEMS'}
          </span>
        )}
      </div>

      {tasks.length === 0 ? (
        <p
          className="mt-3 text-[#5A8A6E]/70 italic"
          style={{ fontFamily: 'Fraunces, ui-serif', fontSize: 16 }}
        >
          Nothing going stale. Good.
        </p>
      ) : (
        <div className="flex flex-col gap-0.5 mt-4">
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
    </section>
  );
}

import { DUMMY_ACTIVE_TASKS } from '@/data/dummy';
import { Task } from '@/types';
import { VillainCard } from '@/components/tasks/VillainCard';

interface VillainSelectionProps {
  onSelect: (task: Task) => void;
}

function sortByUrgency(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (!a.deadline && !b.deadline) return 0;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  });
}

export function VillainSelection({ onSelect }: VillainSelectionProps) {
  const sorted = sortByUrgency(DUMMY_ACTIVE_TASKS);
  const [featured, ...rest] = sorted;

  return (
    <div className="max-w-3xl mx-auto py-6">
      <h2 className="font-display font-bold text-xl text-[#111827] mb-1">
        Choose your{' '}
        <span className="relative inline-block">
          villain
          {/* Hand-drawn orange underline — signature orange accent, not a background fill */}
          <svg
            className="absolute -bottom-0.5 left-0 w-full overflow-visible pointer-events-none"
            viewBox="0 0 52 5"
            fill="none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M1 4 C12 1.5, 26 1, 40 2.2 C46 2.6, 50 1.8, 51 1"
              stroke="#EA580C"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </h2>
      <p className="text-sm text-[#6B7280] mb-6">Pick the task you'll defeat in this session.</p>

      {/* The most overdue task looms full-width — you have to face it or choose to skip it */}
      {featured && (
        <div className="mb-4">
          <VillainCard task={featured} featured onClick={() => onSelect(featured)} />
        </div>
      )}

      {/* Remaining tasks in 2-col grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {rest.map((task) => (
          <VillainCard key={task.id} task={task} onClick={() => onSelect(task)} />
        ))}
      </div>
    </div>
  );
}

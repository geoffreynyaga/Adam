import type { JobContext, JobContextSetting, Task } from '@/types';

import { BossAlertCard } from '@/components/tasks/BossAlertCard';
import { VillainCard } from '@/components/tasks/VillainCard';
import { getJobContexts } from '@/api/contexts.api';
import { getTasks } from '@/api/tasks.api';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

function sortByUrgency(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (!a.deadline && !b.deadline) return 0;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  });
}

export function VillainSelection() {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState<JobContext | null>(null);

  const { data: tasks = [], isLoading, isError } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => getTasks(),
  });
  const { data: jobContexts = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const filtered = activeFilter ? tasks.filter(t => t.jobContext === activeFilter) : tasks;
  const sorted = sortByUrgency(filtered);
  const [featured, ...rest] = sorted;

  function handleSelect(task: Task) {
    navigate('session/', { state: { task } });
  }

  return (
    <div className="max-w-3xl mx-auto py-6">
      <h2 className="font-display font-bold text-xl text-[#111827] mb-1">
        Choose your{' '}
        <span className="relative inline-block">
          villain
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
      <p className="text-sm text-[#6B7280] mb-4">Pick the task you'll defeat in this session.</p>

      {/* Job context filter */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveFilter(null)}
          className={`text-xs px-3 py-1 rounded-full border transition-colors ${
            activeFilter === null
              ? 'bg-stone-900 text-white border-stone-900'
              : 'text-stone-500 border-stone-200 hover:border-stone-400'
          }`}
        >
          All
        </button>
        {contextsLoading ? (
          [80, 96, 72].map(w => (
            <div key={w} className="h-6 rounded-full bg-stone-100 animate-pulse" style={{ width: w }} />
          ))
        ) : jobContexts.length === 0 ? (
          <span className="text-xs text-stone-400 italic">No contexts configured.</span>
        ) : (
          (jobContexts as JobContextSetting[]).map(ctx => (
            <button
              key={ctx.slug}
              onClick={() => setActiveFilter(ctx.slug === activeFilter ? null : ctx.slug as JobContext)}
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                activeFilter === ctx.slug
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'text-stone-500 border-stone-200 hover:border-stone-400'
              }`}
            >
              {ctx.name}
            </button>
          ))
        )}
      </div>

      {isLoading && <p className="text-sm text-stone-400">Loading tasks…</p>}
      {isError && <p className="text-sm text-red-400">Could not load tasks.</p>}

      {!isLoading && !isError && sorted.length === 0 && (
        <p className="text-sm text-stone-400">No open tasks. Add one from the Tasks page.</p>
      )}

      {featured && (
        <div className="mb-5">
          <BossAlertCard
            task={featured}
            onClick={() => handleSelect(featured)}
            onFocus={() => handleSelect(featured)}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {rest.map(task => (
          <VillainCard key={task.id} task={task} onClick={() => handleSelect(task)} />
        ))}
      </div>
    </div>
  );
}

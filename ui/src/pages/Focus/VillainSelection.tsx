import type { JobContext, JobContextSetting, Task } from '@/types';

import { DeferPopover } from '@/components/tasks/DeferPopover';
import { getJobContexts } from '@/api/contexts.api';
import { deferUntil, getTasks, snoozeUntilTomorrow } from '@/api/tasks.api';
import { formatMinutes } from '@/lib/datetime';
import { Priority, getShirtSize, getThemeTier } from '@/lib/taskThemes';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

// Single-card focus view. One task at a time with prev/next/snooze/defer.
// Aging badges and red-from-age are intentionally omitted — the framing
// rework treats them as guilt amplifiers. Deadline-based labels are kept
// out of this view too; the list view still shows them.

const CTX_COLOR: Record<string, string> = {
  canonical: '#D83A2E',
  precision_drones: '#6E66C9',
  personal: '#5A8A6E',
};

function ctxColor(slug?: string): string {
  return (slug && CTX_COLOR[slug]) || '#A5A29B';
}

function sortByUrgency(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (!a.deadline && !b.deadline) return 0;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  });
}

interface FocusCardProps {
  task: Task;
}

function FocusCard({ task }: FocusCardProps) {
  const accent = ctxColor(task.jobContext);
  const ctxLabel = task.jobContext.replace('_', ' ');
  const hasRewrite = task.nextAction && task.nextAction !== task.title;

  return (
    <div
      className="card-frost relative flex flex-col gap-4 p-7 sm:p-9"
      style={{ borderRadius: 24, minHeight: 280 }}
    >
      <span
        aria-hidden="true"
        className="absolute left-0 right-0 top-0 h-[3px] pointer-events-none rounded-t-[24px]"
        style={{ background: accent, opacity: 0.6 }}
      />

      <div
        className="flex items-center gap-2 text-[10.5px] uppercase tracking-[.12em] text-mute font-medium"
        style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
      >
        <span style={{ color: accent }}>{ctxLabel}</span>
        {task.project && (
          <>
            <span className="w-1 h-1 rounded-full bg-current opacity-50" />
            <span className="truncate">{task.project.title}</span>
          </>
        )}
      </div>

      {hasRewrite && (
        <p
          className="m-0 text-ink-2/55 leading-snug truncate"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui', fontSize: 13 }}
        >
          {task.title}
        </p>
      )}

      <h2
        className="m-0 leading-[1.2] text-ink"
        style={{
          fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui',
          fontWeight: 600,
          fontSize: 28,
          letterSpacing: '-0.01em',
        }}
      >
        {task.nextAction || task.title}
      </h2>

      {task.aiDescription && (
        <p className="text-[14px] leading-[1.55] text-ink-2/85 whitespace-pre-wrap">
          {task.aiDescription}
        </p>
      )}

      <div className="mt-auto flex items-center gap-2 pt-4 text-[11px] font-mono text-ink-2/75 tracking-[.04em]">
        <span className="px-2 py-0.5 rounded-full bg-ink/[0.05]">
          {formatMinutes(task.estimatedMinutes || 25)}
        </span>
        {(() => {
          const tier = getThemeTier(task.priority as Priority);
          const TierIcon = tier.Icon;
          return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-ink/[0.05]">
              <TierIcon size={11} aria-hidden="true" />
              {tier.shortLabel}
            </span>
          );
        })()}
        {getShirtSize(task.estimatedMinutes) && (
          <span className="px-2 py-0.5 rounded-full bg-ink/[0.05]">
            {getShirtSize(task.estimatedMinutes)}
          </span>
        )}
      </div>
    </div>
  );
}

export function VillainSelection() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeFilter, setActiveFilter] = useState<JobContext | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const snoozeMutation = useMutation({
    mutationFn: snoozeUntilTomorrow,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const [deferOpen, setDeferOpen] = useState(false);
  const deferMutation = useMutation({
    mutationFn: ({ id, iso }: { id: string; iso: string }) => deferUntil(id, iso),
    onSuccess: () => {
      setDeferOpen(false);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const {
    data: tasks = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => getTasks(),
  });
  const { data: jobContexts = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const sorted = useMemo(() => {
    const filtered = activeFilter ? tasks.filter((t) => t.jobContext === activeFilter) : tasks;
    return sortByUrgency(filtered);
  }, [tasks, activeFilter]);

  // Reset position when the visible set changes underneath the carousel.
  useEffect(() => {
    if (currentIndex >= sorted.length) {
      setCurrentIndex(0);
    }
  }, [sorted.length, currentIndex]);

  const current = sorted[currentIndex];

  function goPrev() {
    setCurrentIndex((i) => (i - 1 + sorted.length) % sorted.length);
  }

  function goNext() {
    setCurrentIndex((i) => (i + 1) % sorted.length);
  }

  function startSession() {
    if (current) navigate('session/', { state: { task: current } });
  }

  function handleSnooze() {
    if (!current || snoozeMutation.isPending) return;
    snoozeMutation.mutate(current.id);
  }

  function handleDefer(iso: string) {
    if (!current || deferMutation.isPending) return;
    deferMutation.mutate({ id: current.id, iso });
  }

  return (
    <div className="max-w-2xl mx-auto py-6">
      <h2 className="font-serif font-bold text-xl text-[#F4F4F1] mb-1">One thing at a time</h2>
      <p className="text-sm text-[#6B7280] mb-4">
        Skim, then start. Not today? Push it and move on.
      </p>

      <div className="flex gap-2 mb-6 flex-wrap">
        <button
          onClick={() => setActiveFilter(null)}
          className={`text-xs px-3 py-1 rounded-full border transition-colors ${
            activeFilter === null
              ? 'bg-ink text-white border-ink'
              : 'text-ink-2 border-ink/15 hover:border-ink/30'
          }`}
        >
          All
        </button>
        {contextsLoading ? (
          [80, 96, 72].map((w) => (
            <div key={w} className="h-6 rounded-full bg-ink/5 animate-pulse" style={{ width: w }} />
          ))
        ) : jobContexts.length === 0 ? (
          <span className="text-xs text-mute italic">No contexts configured.</span>
        ) : (
          (jobContexts as JobContextSetting[]).map((ctx) => (
            <button
              key={ctx.slug}
              onClick={() =>
                setActiveFilter(ctx.slug === activeFilter ? null : (ctx.slug as JobContext))
              }
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                activeFilter === ctx.slug
                  ? 'bg-ink text-white border-ink'
                  : 'text-ink-2 border-ink/15 hover:border-ink/30'
              }`}
            >
              {ctx.name}
            </button>
          ))
        )}
      </div>

      {isLoading && <p className="text-sm text-mute">Loading tasks…</p>}
      {isError && <p className="text-sm text-red-400">Could not load tasks.</p>}

      {!isLoading && !isError && sorted.length === 0 && (
        <p className="text-sm text-mute">No open tasks. Add one from the Tasks page.</p>
      )}

      {current && (
        <>
          <FocusCard task={current} />

          <div className="flex items-center justify-between mt-4 text-xs font-mono text-mute tracking-[.04em]">
            <span>
              {currentIndex + 1} / {sorted.length}
            </span>
            <div className="flex gap-2">
              <button
                onClick={goPrev}
                disabled={sorted.length <= 1}
                className="px-3 py-1.5 rounded-lg border border-ink/15 text-ink-2 hover:border-ink/30 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Prev
              </button>
              <button
                onClick={goNext}
                disabled={sorted.length <= 1}
                className="px-3 py-1.5 rounded-lg border border-ink/15 text-ink-2 hover:border-ink/30 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next →
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <button
              onClick={startSession}
              className="px-4 py-2 rounded-lg bg-ink text-white text-sm font-medium hover:bg-ink/90"
            >
              Start session
            </button>
            <button
              type="button"
              onClick={handleSnooze}
              disabled={snoozeMutation.isPending}
              className="px-3 py-2 rounded-lg border border-ink/15 text-ink-2 text-sm hover:border-ink/30 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {snoozeMutation.isPending ? 'Snoozing…' : 'Not today'}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setDeferOpen((o) => !o)}
                disabled={deferMutation.isPending}
                className="px-3 py-2 rounded-lg border border-ink/15 text-ink-2 text-sm hover:border-ink/30 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deferMutation.isPending ? 'Deferring…' : 'Defer'}
              </button>
              <DeferPopover
                open={deferOpen}
                busy={deferMutation.isPending}
                onPick={handleDefer}
                onClose={() => setDeferOpen(false)}
                className="absolute left-0 top-full mt-2"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

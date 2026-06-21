import type { JobContextSetting, SubTask, Task } from '@/types';
import { cn } from '@/lib/utils';
import { daysFromNow, formatDate, formatMinutes } from '@/lib/datetime';
import { Priority } from '@/lib/taskThemes';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateTask } from '@/api/tasks.api';
import { BossAlertCard } from '@/components/tasks/BossAlertCard';
import { TaskDifficultyChip } from '@/components/tasks/TaskDifficultyChip';

type BucketId = 'pinned' | 'overdue' | 'soon' | 'week' | 'later' | 'none';

interface BucketDef {
  id: BucketId;
  label: string;
  labelClass: string;
  hand?: string;
}

const BUCKETS: BucketDef[] = [
  { id: 'pinned', label: 'High-stakes', labelClass: 'text-rose-700' },
  { id: 'overdue', label: 'Overdue', labelClass: 'text-red-600' },
  { id: 'soon', label: 'Today / Tomorrow', labelClass: 'text-[#C2400A]' },
  { id: 'week', label: 'This week', labelClass: 'text-ink' },
  { id: 'later', label: 'Later', labelClass: 'text-ink-2' },
  { id: 'none', label: 'No deadline', labelClass: 'text-mute' },
];

// Mirrors the backend pin rule: high-stakes AND (no deadline OR ≤ 2 days out).
function isPinned(task: Task): boolean {
  if (!task.isHighStakes) return false;
  if (!task.deadline) return true;
  return daysFromNow(task.deadline) <= 2;
}

function getBucket(task: Task): BucketId {
  if (isPinned(task)) return 'pinned';
  if (!task.deadline) return 'none';
  const days = daysFromNow(task.deadline);
  if (days < 0) return 'overdue';
  if (days <= 1) return 'soon';
  if (days <= 7) return 'week';
  return 'later';
}

function getDueLabel(task: Task): string {
  if (!task.deadline) return 'No deadline';
  const days = daysFromNow(task.deadline);
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days <= 7) return `in ${days}d`;
  return formatDate(task.deadline);
}

function formatCompletedDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function dueChipClass(bucket: BucketId): string {
  switch (bucket) {
    case 'overdue':
      return 'bg-red-100 text-red-700';
    case 'soon':
      return 'bg-orange-100 text-[#7A2A05]';
    case 'week':
      return 'bg-[rgba(42,36,64,.06)] text-ink-2';
    case 'later':
      return 'bg-[rgba(42,36,64,.05)] text-ink-2/80';
    default:
      return 'bg-[rgba(42,36,64,.05)] text-mute';
  }
}

function priorityChipClass(p: number): string {
  switch (p) {
    case 1:
      return 'bg-red-100 text-red-700';
    case 2:
      return 'bg-orange-100 text-[#7A2A05]';
    case 3:
      return 'bg-[rgba(42,36,64,.06)] text-ink';
    case 4:
      return 'bg-[rgba(110,102,201,.10)] text-[#3F3B68]';
    case 5:
      return 'bg-[rgba(90,138,110,.12)] text-[#3F5944]';
    default:
      return 'bg-[rgba(42,36,64,.06)] text-ink';
  }
}

function Chip({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-[7px] py-[2px] font-mono text-[9.5px] font-medium uppercase tracking-[0.10em]',
        className,
      )}
    >
      {children}
    </span>
  );
}

interface TaskCardProps {
  task: Task;
  context?: JobContextSetting;
  onClick: () => void;
}

function SubtaskChecklist({ subtasks }: { subtasks: SubTask[] }) {
  const queryClient = useQueryClient();
  const toggleMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: 'active' | 'completed' }) =>
      updateTask(id, { status: nextStatus }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  return (
    <ul className="mt-1 flex flex-col">
      {subtasks.map((st, index) => {
        const done = st.status === 'completed';
        const completedDate = formatCompletedDate(st.completedAt);
        const isLast = index === subtasks.length - 1;
        return (
          <li key={st.id} className="relative min-h-[25px] pl-10 text-[12.5px]">
            <span
              aria-hidden="true"
              className={cn('absolute left-2 top-0 w-px bg-ink/15', isLast ? 'h-3' : 'h-full')}
            />
            <span
              aria-hidden="true"
              className="absolute left-2 top-3 h-3 w-4 -translate-y-full rounded-bl-md border-b border-l border-ink/20"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (toggleMutation.isPending) return;
                toggleMutation.mutate({ id: st.id, nextStatus: done ? 'active' : 'completed' });
              }}
              className={cn(
                'absolute left-6 top-[5px] flex h-3.5 w-3.5 -translate-x-1/2 items-center justify-center rounded-[4px] border transition-colors',
                done
                  ? 'border-ink bg-ink text-white'
                  : 'border-ink/30 bg-white hover:border-ink/60',
              )}
              aria-checked={done}
              role="checkbox"
            >
              {done && <span className="text-[9px] leading-none">✓</span>}
            </button>
            <span
              className={cn('leading-snug', done ? 'text-ink-2/55 line-through' : 'text-ink-2')}
            >
              {st.title}
              {completedDate && <span className="ml-1">done {completedDate}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function TaskCard({ task, context, onClick }: TaskCardProps) {
  const bucket = getBucket(task);
  const isBoss = task.isBossOfDay;
  const dueLabel = getDueLabel(task);
  const collaborators = task.collaborators ?? [];
  const subtasks = task.subtasks ?? [];
  const hasSubtasks = subtasks.length > 0;
  const doneCount = subtasks.filter((s) => s.status === 'completed').length;
  const progress = hasSubtasks ? Math.round((doneCount / subtasks.length) * 100) : 0;

  return (
    <motion.article
      onClick={onClick}
      whileHover={{ y: -1 }}
      transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
      title={
        task.isHighStakes
          ? task.stakesReason || 'High-stakes — slipping has real downside.'
          : undefined
      }
      className={cn(
        'group grid w-full min-w-0 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 overflow-hidden rounded-2xl border border-[rgba(42,36,64,.10)] bg-white/55 px-3.5 py-3 transition-colors hover:bg-white hover:border-[rgba(42,36,64,.18)] hover:shadow-[0_10px_24px_-20px_rgba(42,36,64,.25)]',
        isBoss && 'bg-gradient-to-br from-peach/55 to-white/70',
        task.isHighStakes && 'ring-1 ring-rose-300/60',
      )}
    >
      <span
        aria-label={context ? `Context: ${context.name}` : 'No context'}
        title={context?.name}
        className="mt-[5px] block h-[12px] w-[12px] flex-none rounded-full ring-1 ring-[rgba(42,36,64,.12)]"
        style={{ background: context?.colorHex ?? 'rgba(42,36,64,.18)' }}
      />

      <div className="flex min-w-0 flex-col gap-1.5">
        {!hasSubtasks && task.nextAction && task.nextAction !== task.title && (
          <span className="font-sans text-[11px] leading-snug text-ink-2/55 truncate">
            {task.title}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'min-w-0 max-w-full font-sans text-[14.5px] leading-snug tracking-[-0.005em] text-ink [overflow-wrap:anywhere]',
              isBoss ? 'font-semibold' : 'font-medium',
            )}
          >
            {hasSubtasks ? task.title : task.nextAction || task.title}
          </span>
          {isBoss && (
            <span className="rounded-full bg-ink px-[7px] py-[3px] font-mono text-[9.5px] font-semibold uppercase tracking-[0.10em] text-peach">
              Boss
            </span>
          )}
        </div>

        {task.project?.title && (
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.02em] text-ink-2/80">
            <span className="text-mute">↳</span>
            <span className="truncate">{task.project.title}</span>
          </div>
        )}

        {hasSubtasks && (
          <div className="mt-1 flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10">
                <div className="h-full rounded-full bg-ink/55" style={{ width: `${progress}%` }} />
              </div>
              <span className="font-mono text-[10.5px] tracking-[0.04em] text-ink-2/75">
                {doneCount}/{subtasks.length}
              </span>
            </div>
            <SubtaskChecklist subtasks={subtasks} />
          </div>
        )}

        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <Chip
            className={cn(
              'inline-flex items-center gap-1 font-semibold tracking-[0.06em]',
              priorityChipClass(Number(task.priority)),
            )}
          >
            <TaskDifficultyChip priority={task.priority as Priority} iconSize={10} />
          </Chip>
          {task.aiDescription && (
            <Chip className="bg-[rgba(110,102,201,.12)] text-[#4F46E5]">AI brief</Chip>
          )}
          {collaborators.length > 0 && (
            <Chip className="bg-[rgba(232,84,13,.10)] text-[#7A2A05] normal-case tracking-normal">
              {collaborators.map((c) => `@${c.handle}`).join(' ')}
            </Chip>
          )}
          {task.status === 'snoozed' && (
            <Chip className="bg-amber-100 text-amber-800">Snoozed</Chip>
          )}
        </div>
      </div>

      <div className="flex flex-none flex-col items-end justify-between gap-2 self-stretch">
        <Chip className={cn('tracking-[0.06em]', dueChipClass(bucket))}>{dueLabel}</Chip>
        {task.estimatedMinutes > 0 && (
          <Chip className="bg-[rgba(42,36,64,.06)] text-ink-2 tracking-[0.06em]">
            {formatMinutes(task.estimatedMinutes)}
          </Chip>
        )}
      </div>
    </motion.article>
  );
}

interface MissionBoardProps {
  tasks: Task[];
  jobContexts: JobContextSetting[];
  contextsLoading?: boolean;
  onTaskClick: (task: Task) => void;
  onVisibleCountChange?: (count: number) => void;
}

export function MissionBoard({
  tasks,
  jobContexts,
  contextsLoading = false,
  onTaskClick,
  onVisibleCountChange,
}: MissionBoardProps) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [ctxFilter, setCtxFilter] = useState<string>('all');

  const ctxBySlug = useMemo(() => {
    const map = new Map<string, JobContextSetting>();
    jobContexts.forEach((c) => map.set(c.slug, c));
    return map;
  }, [jobContexts]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (ctxFilter !== 'all' && t.jobContext !== ctxFilter) return false;
      if (!q) return true;
      const haystack = [
        t.title,
        t.project?.title,
        t.aiDescription,
        ...(t.collaborators ?? []).map((c) => c.handle),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [tasks, search, ctxFilter]);

  useEffect(() => {
    onVisibleCountChange?.(visible.length);
  }, [onVisibleCountChange, visible.length]);

  // Hoist boss-of-day task above the bucket list so it renders as the
  // dramatic full-width card. Subtasks (parent set) are not eligible since
  // BossAlertCard expects a top-level task.
  const bossTask = useMemo(
    () => visible.find((t) => t.isBossOfDay && t.status === 'active') ?? null,
    [visible],
  );

  const grouped = useMemo(() => {
    const map = new Map<BucketId, Task[]>();
    BUCKETS.forEach((b) => map.set(b.id, []));
    visible.forEach((t) => {
      if (bossTask && t.id === bossTask.id) return;
      const list = map.get(getBucket(t));
      if (list) list.push(t);
    });
    return map;
  }, [visible, bossTask]);

  return (
    <section className="card-frost px-3 py-3 md:px-5 md:py-4 shadow-[0_12px_32px_-22px_rgba(42,36,64,.18)]">
      <div className="mb-3 flex flex-col gap-2.5 px-1 md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tasks, @people, or /projects"
          className="min-h-[40px] w-full rounded-xl border border-[rgba(42,36,64,.10)] bg-white/65 px-3 text-[13px] text-ink placeholder:text-mute focus:border-ink focus:bg-white focus:outline-none md:w-[280px]"
        />
        {contextsLoading ? (
          <div className="h-10 w-full animate-pulse rounded-xl bg-stone-100 md:w-[280px]" />
        ) : (
          <div
            role="radiogroup"
            className="flex items-center gap-1 overflow-x-auto rounded-xl border border-[rgba(42,36,64,.10)] bg-white/55 p-[3px]"
            style={{ scrollbarWidth: 'none' }}
          >
            {[{ slug: 'all', name: 'All contexts' }, ...jobContexts].map((opt) => {
              const active = ctxFilter === opt.slug;
              return (
                <button
                  key={opt.slug}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCtxFilter(opt.slug)}
                  className={cn(
                    'flex-shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                    active ? 'bg-ink text-peach' : 'text-ink-2 hover:bg-[rgba(42,36,64,.06)]',
                  )}
                >
                  {opt.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {bossTask && (
        <div className="mb-4 px-1">
          <BossAlertCard
            task={bossTask}
            onClick={() => onTaskClick(bossTask)}
            onFocus={() => navigate('/ui/focus/')}
          />
        </div>
      )}

      <div className="flex flex-col gap-5 px-1 py-1">
        <AnimatePresence>
          {BUCKETS.map((b) => {
            const items = grouped.get(b.id) ?? [];
            if (items.length === 0) return null;
            return (
              <motion.div
                key={b.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                className="flex flex-col gap-2"
              >
                <div className="mb-1 flex items-baseline gap-2.5 border-b border-dashed border-[rgba(42,36,64,.10)] px-1 pb-1">
                  <span
                    className={cn(
                      'font-mono text-[11px] font-semibold uppercase tracking-[0.16em]',
                      b.labelClass,
                    )}
                  >
                    {b.label}
                  </span>
                  <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-mute">
                    {items.length}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {items.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      context={ctxBySlug.get(t.jobContext)}
                      onClick={() => onTaskClick(t)}
                    />
                  ))}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {visible.length === 0 && (
          <div className="px-4 py-8 text-center font-serif text-[18px] italic text-mute">
            No tasks match.
            <span className="ml-2 font-handwritten not-italic text-[18px] text-primary">
              try clearing the search
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

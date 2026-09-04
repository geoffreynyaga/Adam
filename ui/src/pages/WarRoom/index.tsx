/*
 * War Room — Orizuru
 *
 * THESIS: a day is one sheet folded a set number of times, in order, one fold
 * at a time. No card grid, no simultaneous regions, no hero-metric tiles.
 * OWN-WORLD: flat paper, sumi ink, one vermilion as a solid field. Hairline
 * rules divide; containers do not. A numbered margin column runs the left edge.
 * STORY: read one number, one title, one action, leave.
 * FIRST VIEWPORT: date and name small at top; fold 01 at display scale with its
 * deadline and a single vermilion action; remaining folds as numbered rules.
 * FORM: orizuru fold sequence, grounded candidate 3, seed f44ec021, staged as a
 * plain ordered sequence.
 */

import { BalanceSection } from './BalanceSection';
import { BriefingContent } from '@/components/intelligence/BriefingContent';
import { CalendarPreview } from './CalendarPreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { MoodCheckInCard } from '@/components/mood/MoodCheckInCard';
import { PeopleToPing } from './PeopleToPing';
import { StaleItemsSection } from './StaleItemsSection';
import type { Task } from '@/types';
import { daysFromNow } from '@/lib/datetime';
import { getMe } from '@/api/accounts.api';
import { getMeetingSuggestions } from '@/api/calendar.api';
import { getTasks, getWeeklyStats } from '@/api/tasks.api';
import { getTodayBriefing } from '@/api/intelligence.api';
import { type ReactNode, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

// ─── Context ─────────────────────────────────────────────────────────────────
// Contexts carry no color. Orange used to mean both "accent" and "canonical",
// so the accent could never be read as "this is the action". Context is a text
// label plus a rule treatment.

const CONTEXT_LABEL: Record<string, string> = {
  canonical: 'canonical',
  precision_drones: 'drones',
  personal: 'personal',
};

const CONTEXT_RULE: Record<string, string> = {
  canonical: 'none',
  precision_drones: '3 2',
  personal: '1 2',
};

function ContextRule({ context }: { context: string }) {
  const dash = CONTEXT_RULE[context] ?? 'none';
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="1"
      viewBox="0 0 18 1"
      className="flex-shrink-0"
      preserveAspectRatio="none"
    >
      <line
        x1="0"
        y1="0.5"
        x2="18"
        y2="0.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray={dash === 'none' ? undefined : dash}
      />
    </svg>
  );
}

// ─── Deadline ────────────────────────────────────────────────────────────────

function deadlineText(deadline?: string): { text: string; overdue: boolean } | null {
  if (!deadline) return null;
  const days = daysFromNow(deadline);
  if (days < 0) {
    const n = Math.abs(days);
    return { text: n === 1 ? '1 day past' : `${n} days past`, overdue: true };
  }
  if (days === 0) return { text: 'due today', overdue: false };
  if (days === 1) return { text: 'due tomorrow', overdue: false };
  return { text: `due in ${days} days`, overdue: false };
}

// ─── Fold ────────────────────────────────────────────────────────────────────

function FoldNumber({ n, active }: { n: number; active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`fold-num ${active ? 'fold-num-active' : ''} select-none`}
    >
      {String(n).padStart(2, '0')}
    </span>
  );
}

/** Fold 01. The one that matters, at display scale. */
function LeadFold({
  task,
  onOpen,
  onStart,
}: {
  task: Task;
  onOpen: () => void;
  onStart: () => void;
}) {
  const due = deadlineText(task.deadline);
  const context = CONTEXT_LABEL[task.jobContext] ?? task.jobContext;

  return (
    <section className="fold-lead grid grid-cols-[36px_1fr] gap-x-5 md:grid-cols-[56px_1fr] md:gap-x-8">
      <div className="pt-[0.6rem]">
        <FoldNumber n={1} active />
      </div>

      <div className="min-w-0">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-left text-sumi hover:text-primary transition-colors duration-150"
          style={{
            fontSize: 'clamp(26px, 3.4vw, 44px)',
            fontWeight: 500,
            lineHeight: 1.12,
            letterSpacing: '-0.02em',
          }}
        >
          {task.title}
        </button>

        <p className="measure mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
          <span className="inline-flex items-center gap-2">
            <ContextRule context={task.jobContext} />
            {context}
          </span>
          {due && (
            <>
              <span aria-hidden="true" className="text-mute">
                ·
              </span>
              <span className={due.overdue ? 'text-primary' : undefined}>{due.text}</span>
            </>
          )}
          {task.estimatedMinutes > 0 && (
            <>
              <span aria-hidden="true" className="text-mute">
                ·
              </span>
              <span>{task.estimatedMinutes} min</span>
            </>
          )}
        </p>

        <button
          type="button"
          onClick={onStart}
          className="mt-5 inline-flex items-center bg-primary px-5 py-2.5 text-[14px] font-medium text-paper transition-colors duration-150 hover:bg-primary-hover"
          style={{ borderRadius: 2 }}
        >
          Start this
        </button>
      </div>
    </section>
  );
}

/** Folds 02..n. One line each, divided by a hairline. */
function Fold({ n, task, onOpen }: { n: number; task: Task; onOpen: () => void }) {
  const due = deadlineText(task.deadline);
  const context = CONTEXT_LABEL[task.jobContext] ?? task.jobContext;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group grid w-full grid-cols-[36px_1fr] gap-x-5 border-t border-rule py-3 text-left transition-colors duration-150 hover:border-rule-2 md:grid-cols-[56px_1fr] md:gap-x-8"
    >
      <div className="pt-[0.15rem]">
        <FoldNumber n={n} />
      </div>

      <div className="min-w-0">
        <p className="text-[15px] font-medium leading-snug text-sumi transition-colors duration-150 group-hover:text-primary">
          {task.title}
        </p>
        <p className="measure mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-ink-2">
          <span className="inline-flex items-center gap-2">
            <ContextRule context={task.jobContext} />
            {context}
          </span>
          {due && (
            <>
              <span aria-hidden="true" className="text-mute">
                ·
              </span>
              <span className={due.overdue ? 'text-primary' : undefined}>{due.text}</span>
            </>
          )}
          {task.project && (
            <>
              <span aria-hidden="true" className="text-mute">
                ·
              </span>
              <span className="truncate">{task.project.title}</span>
            </>
          )}
        </p>
      </div>
    </button>
  );
}

// ─── Section heading ─────────────────────────────────────────────────────────
// More space above than below, per the spacing rhythm.

function Heading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="text-[13px] font-medium text-ink-2">{children}</h2>
      {action}
    </div>
  );
}

function TextLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[13px] text-ink-2 underline decoration-rule-2 underline-offset-4 transition-colors duration-150 hover:text-primary hover:decoration-primary"
    >
      {children}
    </button>
  );
}

// ─── Brief ───────────────────────────────────────────────────────────────────

const BRIEFING_STORAGE_KEY = 'warroom:briefing:expanded';

function Brief({ text }: { text: string }) {
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BRIEFING_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  function toggle() {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(BRIEFING_STORAGE_KEY, String(next));
    } catch {
      // storage unavailable; state still works for this session
    }
  }

  return (
    <section>
      <Heading action={<TextLink onClick={toggle}>{expanded ? 'Less' : 'More'}</TextLink>}>
        Today
      </Heading>
      <div
        className={expanded ? '' : 'overflow-hidden'}
        style={
          expanded
            ? undefined
            : {
                // Deep enough to clear the opening lines plus the first two
                // actions. Masked so the cut reads as "more below" rather than
                // as a glyph sliced in half.
                maxHeight: 264,
                maskImage: 'linear-gradient(to bottom, #000 208px, transparent 264px)',
                WebkitMaskImage: 'linear-gradient(to bottom, #000 208px, transparent 264px)',
              }
        }
      >
        <BriefingContent text={text} />
      </div>
    </section>
  );
}

// ─── Pending meeting items ───────────────────────────────────────────────────

function PendingItems() {
  const navigate = useNavigate();
  const { data: suggestions = [] } = useQuery({
    queryKey: ['meeting-suggestions', 'pending'],
    queryFn: () => getMeetingSuggestions({ status: 'pending' }),
  });

  if (!suggestions.length) return null;

  return (
    <section>
      <Heading>From meetings</Heading>
      <button
        type="button"
        onClick={() => navigate('/ui/suggestions/')}
        className="group w-full border-t border-rule py-3 text-left"
      >
        <p className="text-[15px] font-medium text-sumi transition-colors duration-150 group-hover:text-primary">
          {suggestions.length === 1
            ? '1 action item waiting'
            : `${suggestions.length} action items waiting`}
        </p>
        <p className="measure mt-1.5 truncate text-[13px] text-ink-2">
          {suggestions[0].meeting_title}
        </p>
      </button>
    </section>
  );
}

// ─── Week ────────────────────────────────────────────────────────────────────
// Prose, not stat tiles. No judgement attached to any number.

function Week({
  completed,
  onTime,
}: {
  completed?: number;
  onTime?: number;
}) {
  if (completed === undefined) return null;
  return (
    <section>
      <Heading>This week</Heading>
      <p className="measure border-t border-rule pt-3 text-[15px] leading-relaxed text-sumi">
        {completed === 0 ? 'Nothing finished yet.' : `${completed} finished.`}
        {onTime !== undefined && completed > 0 && (
          <span className="text-ink-2"> {onTime}% of those on time.</span>
        )}
      </p>
    </section>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function WarRoom() {
  const navigate = useNavigate();
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showAll, setShowAll] = useState(false);

  const {
    data: tasks = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => getTasks(),
  });

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => getMe() });
  const { data: briefing } = useQuery({
    queryKey: ['daily-briefing'],
    queryFn: () => getTodayBriefing(),
  });
  const { data: weeklyStats } = useQuery({
    queryKey: ['weekly-stats'],
    queryFn: () => getWeeklyStats(),
  });

  const staleTasks = tasks.filter((t) => t.status === 'stale');
  const active = tasks.filter((t) => t.status !== 'stale');

  const lead = useMemo(() => {
    if (!active.length) return null;
    const now = new Date();
    const overdueBoss = active.find(
      (t) => t.isBossOfDay && t.status === 'active' && t.deadline && new Date(t.deadline) < now,
    );
    if (overdueBoss) return overdueBoss;
    const todayBoss = active.find(
      (t) => t.isBossOfDay && t.status === 'active' && t.deadline && daysFromNow(t.deadline) === 0,
    );
    if (todayBoss) return todayBoss;
    const overdueUrgent = active.find(
      (t) => t.priority <= 2 && t.deadline && new Date(t.deadline) < now,
    );
    if (overdueUrgent) return overdueUrgent;
    return active[0];
  }, [active]);

  const rest = active.filter((t) => t.id !== lead?.id);
  const REST_LIMIT = 6;
  const visible = showAll ? rest : rest.slice(0, REST_LIMIT);
  const hidden = rest.length - visible.length;

  const today = new Date();
  const dateLine = today.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <>
      <div className="h-full overflow-y-auto bg-paper">
        <div className="mx-auto max-w-[1280px] px-6 pb-16 pt-8 md:px-10 md:pt-10">
          {/* Header */}
          <header className="grid grid-cols-[36px_1fr] gap-x-5 md:grid-cols-[56px_1fr] md:gap-x-8">
            <div />
            <div className="flex items-baseline justify-between gap-4">
              <p className="measure text-[13px] text-ink-2">
                {dateLine}
                {me?.first_name && (
                  <span className="text-sumi">
                    {'  '}
                    {greeting(today.getHours())}, {me.first_name}.
                  </span>
                )}
              </p>
              <TextLink onClick={() => navigate('/ui/tasks/')}>Capture</TextLink>
            </div>
          </header>

          {/* Two columns from here: the sequence leads, context sits beside it
              rather than below, so the sheet does not run on vertically. */}
          <div className="mt-8 grid gap-x-14 md:mt-10 lg:grid-cols-[1.55fr_1fr]">
            {/* The sequence */}
            <div className="min-w-0">
              {isError && (
                <p className="text-[15px] text-ink-2">
                  Could not reach the server. Your work is safe; this page just cannot see it right
                  now.
                </p>
              )}

              {!isError && isLoading && (
                <div className="grid grid-cols-[36px_1fr] gap-x-5 md:grid-cols-[56px_1fr] md:gap-x-8">
                  <div />
                  <div className="h-14 w-2/3 bg-paper-2" />
                </div>
              )}

              {!isError && !isLoading && lead && (
                <LeadFold
                  task={lead}
                  onOpen={() => setEditingTask(lead)}
                  onStart={() => navigate('/ui/focus/')}
                />
              )}

              {!isError && !isLoading && !lead && (
                <section className="grid grid-cols-[36px_1fr] gap-x-5 md:grid-cols-[56px_1fr] md:gap-x-8">
                  <div />
                  <p
                    className="text-sumi"
                    style={{ fontSize: 'clamp(24px, 3vw, 36px)', fontWeight: 500, lineHeight: 1.15 }}
                  >
                    Nothing is waiting on you.
                  </p>
                </section>
              )}

              {!isError && visible.length > 0 && (
                <div className="mt-8 md:mt-10">
                  {visible.map((task, i) => (
                    <Fold key={task.id} n={i + 2} task={task} onOpen={() => setEditingTask(task)} />
                  ))}
                  <div className="border-t border-rule pt-3">
                    {hidden > 0 ? (
                      <TextLink onClick={() => setShowAll(true)}>
                        {hidden === 1 ? 'Show 1 more' : `Show ${hidden} more`}
                      </TextLink>
                    ) : (
                      <TextLink onClick={() => navigate('/ui/tasks/')}>All tasks</TextLink>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-12 space-y-10">
                {weeklyStats?.context_breakdown && weeklyStats.context_breakdown.length > 0 && (
                  <BalanceSection breakdown={weeklyStats.context_breakdown} />
                )}
                <Week completed={weeklyStats?.tasks_completed} onTime={weeklyStats?.on_time_rate} />
                <StaleItemsSection tasks={staleTasks} onTaskClick={setEditingTask} />
              </div>
            </div>

            {/* Context. Present, unlit. */}
            <aside className="mt-12 min-w-0 space-y-10 lg:mt-0 lg:border-l lg:border-rule lg:pl-14">
              {briefing?.summary && <Brief text={briefing.summary} />}
              <CalendarPreview />
              <PeopleToPing />
              <PendingItems />
              <MoodCheckInCard />
            </aside>
          </div>
        </div>
      </div>
      <EditTaskPanel task={editingTask} onClose={() => setEditingTask(null)} />
    </>
  );
}

import { BalanceSection } from './BalanceSection';
import { BossAlertCard } from '@/components/tasks/BossAlertCard';
import { BriefingContent } from '@/components/intelligence/BriefingContent';
import { CalendarPreview } from './CalendarPreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { MoodCheckInCard } from '@/components/mood/MoodCheckInCard';
import { PeopleToPing } from './PeopleToPing';
import { StaleItemsSection } from './StaleItemsSection';
import { StatCard } from '@/components/ui/StatCard';
import type { Task } from '@/types';
import { UrgentTaskCard } from '@/components/tasks/UrgentTaskCard';
import { daysFromNow } from '@/lib/datetime';
import { getMe } from '@/api/accounts.api';
import { getMeetingSuggestions } from '@/api/calendar.api';
import { getTasks } from '@/api/tasks.api';
import { getTodayBriefing } from '@/api/intelligence.api';
import { getWeeklyStats } from '@/api/tasks.api';
import { motion } from 'framer-motion';
import { type ReactNode, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

// ─── Up Next grid ─────────────────────────────────────────────────────────────

const TILT_POOL = [
  '-rotate-1',
  'rotate-2',
  '-rotate-2',
  'rotate-1',
  '-rotate-3',
  'rotate-3',
  '',
  'rotate-1',
  '-rotate-1',
  '',
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const MOBILE_LIMIT = 5;

function UpNextGridWithEdit({
  tasks,
  onTaskClick,
}: {
  tasks: Task[];
  onTaskClick: (task: Task) => void;
}) {
  const tilts = useMemo(() => shuffle(TILT_POOL), []);
  if (!tasks.length) return null;

  return (
    <div className="gap-5 columns-1 md:columns-3">
      {tasks.map((task, i) => (
        <motion.div
          key={task.id}
          className={`mb-3 sm:mb-7 break-inside-avoid ${i >= MOBILE_LIMIT ? 'hidden md:block' : ''}`}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: i * 0.07, ease: 'easeOut' }}
        >
          <UrgentTaskCard
            task={task}
            size={i === 0 ? 'large' : 'normal'}
            rotation={tilts[i]}
            isHero={i === 0}
            onClick={() => onTaskClick(task)}
          />
        </motion.div>
      ))}
    </div>
  );
}

function RightSideLabel({ children }: { children: string }) {
  return <p className="eyebrow mb-2">{children}</p>;
}

// ─── Morning header ──────────────────────────────────────────────────────────

const SQUIGGLE_BG =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 12'><path d='M2 8 Q 50 1 100 6 T 198 5' stroke='%23E8540D' stroke-width='2.2' fill='none' stroke-linecap='round'/></svg>\") no-repeat center/100% 100%";

function MorningHeader({ firstName }: { firstName?: string }) {
  const navigate = useNavigate();
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const emphasized = firstName ?? 'morning';
  const prefix = firstName ? 'Good morning, ' : 'Good ';

  return (
    <header className="flex flex-shrink-0 items-start justify-between gap-6 px-4 pt-7 pb-3 md:px-12 md:pt-8">
      <div className="flex flex-col min-w-0">
        <span className="eyebrow mb-2">{today}</span>
        <h1
          className="text-ink leading-[1.05] tracking-[-0.015em]"
          style={{
            fontFamily: 'Fraunces, ui-serif',
            fontWeight: 300,
            fontSize: 'clamp(22px, 4.2vw, 40px)',
            fontVariationSettings: '"opsz" 144, "SOFT" 80',
          }}
        >
          {prefix}
          <span className="relative inline-block text-primary italic font-normal whitespace-nowrap">
            {emphasized}
            <span
              aria-hidden="true"
              className="absolute left-[-2%] right-[-4%] -bottom-2 h-[11px] pointer-events-none"
              style={{ background: SQUIGGLE_BG }}
            />
            <span aria-hidden="true" className="text-ink not-italic">
              .
            </span>
          </span>
        </h1>
        <span
          className="hidden md:inline-block mt-2 text-primary self-start"
          style={{
            fontFamily: 'Caveat, cursive',
            fontSize: 20,
            fontWeight: 500,
            transform: 'rotate(-1.2deg)',
          }}
        >
          the deck is stacked. let's clear it.
        </span>
      </div>

      <div className="flex flex-shrink-0 items-center gap-3">
        <IconBtn label="Notifications" onClick={() => navigate('/ui/suggestions/')}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </IconBtn>
        <IconBtn label="Quick capture" onClick={() => navigate('/ui/tasks/')}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </IconBtn>
      </div>
    </header>
  );
}

function IconBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="flex items-center justify-center w-[38px] h-[38px] rounded-full border border-ink/10 text-ink transition-all duration-200 hover:-translate-y-px hover:bg-white hover:shadow-[0_6px_14px_-8px_rgba(42,36,64,.2)]"
      style={{
        background: 'rgba(255,255,255,.62)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      }}
    >
      {children}
    </button>
  );
}

// ─── Pending suggestions card ─────────────────────────────────────────────────

function PendingSuggestionsCard() {
  const navigate = useNavigate();
  const { data: suggestions = [] } = useQuery({
    queryKey: ['meeting-suggestions', 'pending'],
    queryFn: () => getMeetingSuggestions({ status: 'pending' }),
  });

  if (!suggestions.length) return null;

  return (
    <div
      className="rounded-xl bg-white border border-stone-200 px-4 py-3 cursor-pointer hover:border-ink/30 transition-colors"
      onClick={() => navigate('/ui/suggestions/')}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold flex-shrink-0">
            {suggestions.length}
          </span>
          <p className="text-xs font-medium text-stone-700 truncate">
            {suggestions.length === 1 ? 'Pending action item' : 'Pending action items'} from
            meetings
          </p>
        </div>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="text-stone-400 flex-shrink-0"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </div>
      <p className="text-[11px] text-stone-400 mt-1 ml-7 truncate">
        {suggestions[0].meeting_title}
        {suggestions.length > 1 ? ` +${suggestions.length - 1} more` : ''}
      </p>
    </div>
  );
}

// ─── Context breakdown row ─────────────────────────────────────────────────────

function ContextBreakdown({
  breakdown,
}: {
  breakdown: { slug: string; name: string; completed: number; active: number }[];
}) {
  if (!breakdown.length) return null;
  return (
    <div className="flex gap-3 mt-2">
      {breakdown.map((ctx) => (
        <div key={ctx.slug} className="flex-1 min-w-0">
          <p className="text-[10px] text-stone-500 truncate">{ctx.name}</p>
          <p className="text-xs font-semibold text-stone-700">
            {ctx.completed}
            <span className="text-stone-400 font-normal">/{ctx.active + ctx.completed}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

// ─── Briefing card ────────────────────────────────────────────────────────────

const BRIEFING_STORAGE_KEY = 'warroom:briefing:expanded';

// Status communicated through a small label + dot, not card color or borders.
// Inspired by Calm's information cards: neutral container, typography does the work.
const briefingStatusLabel: Record<'normal' | 'heavy' | 'critical', string> = {
  normal: 'Clear day',
  heavy: 'Busy day ahead',
  critical: 'Packed schedule',
};

function BriefingCard({ text, status }: { text: string; status: 'normal' | 'heavy' | 'critical' }) {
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
      // storage unavailable, state still works for this session
    }
  }

  return (
    <div
      className="card-frost px-6 py-5 shadow-[0_10px_30px_-20px_rgba(42,36,64,.18)]"
      style={{ borderRadius: 22 }}
    >
      <div className="flex items-center gap-2.5 mb-3">
        <span className="eyebrow">Threat brief</span>
        <span
          className="ml-auto text-primary lowercase"
          style={{
            fontFamily: 'Caveat, cursive',
            fontSize: 19,
            fontWeight: 500,
            transform: 'rotate(-2deg)',
            display: 'inline-block',
          }}
        >
          {briefingStatusLabel[status].toLowerCase()}
        </span>
      </div>

      <div className={`overflow-hidden ${expanded ? '' : 'max-h-[7rem] line-clamp-5'}`}>
        <BriefingContent text={text} />
      </div>

      <button
        onClick={toggle}
        className="mt-3 flex items-center gap-1 text-[11px] text-mute hover:text-ink transition-colors"
        style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace', letterSpacing: '.08em' }}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        >
          <path
            d="M2 4l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {expanded ? 'COLLAPSE' : 'EXPAND'}
      </button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function WarRoom() {
  const navigate = useNavigate();
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => getTasks(),
  });

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => getMe(),
  });

  const { data: briefing } = useQuery({
    queryKey: ['daily-briefing'],
    queryFn: () => getTodayBriefing(),
  });

  const { data: weeklyStats } = useQuery({
    queryKey: ['weekly-stats'],
    queryFn: () => getWeeklyStats(),
  });

  const staleTasks = tasks.filter((t) => t.status === 'stale');
  const orderedActiveTasks = tasks.filter((t) => t.status !== 'stale');

  // Pick the most dangerous task for the Boss Alert card
  const bossAlertTask = useMemo(() => {
    if (!orderedActiveTasks.length) return null;
    const now = new Date();

    // 1. Overdue boss task — most overdue first (already sorted by deadline asc)
    // Only active boss counts; completed bosses retain the flag for training
    // history but should not surface in today's UI.
    const overdueBoss = orderedActiveTasks.find(
      (t) => t.isBossOfDay && t.status === 'active' && t.deadline && new Date(t.deadline) < now,
    );
    if (overdueBoss) return overdueBoss;

    // 2. Boss task due today
    const todayBoss = orderedActiveTasks.find((t) => {
      if (!t.isBossOfDay || t.status !== 'active' || !t.deadline) return false;
      return daysFromNow(t.deadline) === 0;
    });
    if (todayBoss) return todayBoss;

    // 3. Overdue non-boss P1/P2
    const overdueUrgent = orderedActiveTasks.find(
      (t) => t.priority <= 2 && t.deadline && new Date(t.deadline) < now,
    );
    if (overdueUrgent) return overdueUrgent;

    // 4. Fallback: top task
    return orderedActiveTasks[0];
  }, [orderedActiveTasks]);

  const upNext = orderedActiveTasks.filter((t) => t.id !== bossAlertTask?.id).slice(0, 9);

  return (
    <>
      <div className="flex flex-col h-full">
        <MorningHeader firstName={me?.first_name} />
        <main className="flex-1 overflow-y-auto px-4 pt-3 pb-10 md:px-12">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {/* ── Main column ──────────────────────────────── */}
            <div className="space-y-5 md:col-span-2">
              {briefing?.summary && (
                <BriefingCard text={briefing.summary} status={briefing.status ?? 'normal'} />
              )}

              {isLoading && <div className="bg-[#111827] rounded-xl p-5 animate-pulse h-40" />}

              {!isLoading && bossAlertTask && (
                <BossAlertCard
                  task={bossAlertTask}
                  onClick={() => setEditingTask(bossAlertTask)}
                  onFocus={() => navigate('/ui/focus/')}
                />
              )}

              {!isLoading && upNext.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="eyebrow">Up next</p>
                    <button
                      onClick={() => navigate('/ui/tasks/')}
                      className="text-[11px] text-mute hover:text-ink transition-colors flex items-center gap-1"
                      style={{
                        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                        letterSpacing: '.06em',
                      }}
                    >
                      VIEW ALL <span aria-hidden="true">→</span>
                    </button>
                  </div>
                  <UpNextGridWithEdit tasks={upNext} onTaskClick={setEditingTask} />
                </div>
              )}

              {weeklyStats?.context_breakdown && weeklyStats.context_breakdown.length > 0 && (
                <BalanceSection breakdown={weeklyStats.context_breakdown} />
              )}

              <StaleItemsSection tasks={staleTasks} onTaskClick={setEditingTask} />
            </div>

            {/* ── Right column ─────────────────────────────── */}
            <div className="space-y-5">
              <MoodCheckInCard />
              <PeopleToPing />
              <CalendarPreview />
              <PendingSuggestionsCard />

              <div
                className="relative overflow-hidden border border-ink/10 rounded-[18px] p-4"
                style={{
                  background:
                    'linear-gradient(160deg, rgba(239,230,240,.85), rgba(255,255,255,.55))',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                }}
              >
                <RightSideLabel>This week</RightSideLabel>
                <div className="grid grid-cols-3 gap-2.5">
                  <StatCard
                    label="Done"
                    value={weeklyStats?.tasks_completed ?? '—'}
                    sub="this week"
                  />
                  <StatCard
                    label="On time"
                    value={weeklyStats ? `${weeklyStats.on_time_rate}%` : '—'}
                    sub="of done"
                  />
                  <StatCard
                    label="Overdue"
                    value={weeklyStats?.tasks_overdue ?? '—'}
                    sub="lower better"
                  />
                </div>
                {weeklyStats?.context_breakdown && weeklyStats.context_breakdown.length > 0 && (
                  <ContextBreakdown breakdown={weeklyStats.context_breakdown} />
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
      <EditTaskPanel task={editingTask} onClose={() => setEditingTask(null)} />
    </>
  );
}

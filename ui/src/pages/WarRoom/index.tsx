import { BossAlertCard } from '@/components/tasks/BossAlertCard';
import { BriefingContent } from '@/components/intelligence/BriefingContent';
import { CalendarPreview } from './CalendarPreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { MoodCheckInCard } from '@/components/mood/MoodCheckInCard';
import { PageWrapper } from '@/components/layout/PageWrapper';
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
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

// ─── Up Next grid ─────────────────────────────────────────────────────────────

const TILT_POOL = [
  '-rotate-1', 'rotate-2', '-rotate-2', 'rotate-1',
  '-rotate-3', 'rotate-3', '', 'rotate-1', '-rotate-1', '',
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function UpNextGridWithEdit({ tasks, onTaskClick }: { tasks: Task[]; onTaskClick: (task: Task) => void }) {
  if (!tasks.length) return null;
  const tilts = useMemo(() => shuffle(TILT_POOL), []);

  return (
    <div className="gap-5 columns-1 md:columns-3">
      {tasks.map((task, i) => (
        <motion.div
          key={task.id}
          className="mb-7 break-inside-avoid"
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
  return (
    <p
      className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-2"
      style={{ fontFamily: 'Syne, ui-sans-serif' }}
    >
      {children}
    </p>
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
      className="rounded-xl bg-white border border-stone-200 px-4 py-3 cursor-pointer hover:border-stone-300 transition-colors"
      onClick={() => navigate('/ui/suggestions/')}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold flex-shrink-0">
            {suggestions.length}
          </span>
          <p className="text-xs font-medium text-stone-700 truncate">
            {suggestions.length === 1 ? 'Pending action item' : 'Pending action items'} from meetings
          </p>
        </div>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-stone-400 flex-shrink-0">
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

function ContextBreakdown({ breakdown }: { breakdown: { slug: string; name: string; completed: number; active: number }[] }) {
  if (!breakdown.length) return null;
  return (
    <div className="flex gap-3 mt-2">
      {breakdown.map(ctx => (
        <div key={ctx.slug} className="flex-1 min-w-0">
          <p className="text-[10px] text-stone-500 truncate">{ctx.name}</p>
          <p className="text-xs font-semibold text-stone-700">
            {ctx.completed}<span className="text-stone-400 font-normal">/{ctx.active + ctx.completed}</span>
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

const briefingDotColor: Record<'normal' | 'heavy' | 'critical', string> = {
  normal: 'bg-stone-300',
  heavy: 'bg-stone-500',
  critical: 'bg-stone-700',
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
    <div className="rounded-xl bg-white border border-stone-200">
      {/* Status indicator: dot + label in the card header */}
      <div className="flex items-center gap-2 px-4 pt-3 pb-1">
        <span className={`inline-block w-1.5 h-1.5 rounded-full ${briefingDotColor[status]}`} />
        <span
          className="text-[10px] font-bold uppercase tracking-widest text-stone-400"
          style={{ fontFamily: 'Syne, ui-sans-serif' }}
        >
          {briefingStatusLabel[status]}
        </span>
      </div>

      <div className={`px-4 pt-1 ${expanded ? 'pb-1' : 'pb-3'} overflow-hidden`}>
        <div className={expanded ? '' : 'max-h-[6.5rem] overflow-hidden line-clamp-5'}>
          <BriefingContent text={text} />
        </div>
      </div>
      <button
        onClick={toggle}
        className="w-full flex items-center justify-center gap-1 px-4 py-2 text-[11px] font-medium text-stone-400 hover:text-stone-600 transition-colors"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        >
          <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {expanded ? 'Collapse' : 'Expand'}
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

  const staleTasks = tasks.filter(t => t.status === 'stale');
  const orderedActiveTasks = tasks.filter(t => t.status !== 'stale');

  // Pick the most dangerous task for the Boss Alert card
  const bossAlertTask = useMemo(() => {
    if (!orderedActiveTasks.length) return null;
    const now = new Date();

    // 1. Overdue boss task — most overdue first (already sorted by deadline asc)
    const overdueBoss = orderedActiveTasks.find(
      t => t.villainLevel === 'boss' && t.deadline && new Date(t.deadline) < now
    );
    if (overdueBoss) return overdueBoss;

    // 2. Boss task due today
    const todayBoss = orderedActiveTasks.find(t => {
      if (t.villainLevel !== 'boss' || !t.deadline) return false;
      return daysFromNow(t.deadline) === 0;
    });
    if (todayBoss) return todayBoss;

    // 3. Overdue non-boss P1/P2
    const overdueUrgent = orderedActiveTasks.find(
      t => t.priority <= 2 && t.deadline && new Date(t.deadline) < now
    );
    if (overdueUrgent) return overdueUrgent;

    // 4. Fallback: top task
    return orderedActiveTasks[0];
  }, [orderedActiveTasks]);

  const upNext = orderedActiveTasks
    .filter(t => t.id !== bossAlertTask?.id)
    .slice(0, 9);

  const greeting = me?.first_name ? `Good morning, ${me.first_name}.` : 'Good morning.';

  return (
    <>
    <PageWrapper title={greeting}>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

        {/* ── Main column ──────────────────────────────── */}
        <div className="space-y-5 md:col-span-2">

          {briefing?.summary && (
            <BriefingCard
              text={briefing.summary}
              status={briefing.status ?? 'normal'}
            />
          )}

          {isLoading && (
            <div className="bg-[#111827] rounded-xl p-5 animate-pulse h-40" />
          )}

          {!isLoading && bossAlertTask && (
            <BossAlertCard
              task={bossAlertTask}
              onClick={() => setEditingTask(bossAlertTask)}
              onFocus={() => navigate('/ui/focus/')}
            />
          )}

          {!isLoading && upNext.length > 0 && (
            <div>
              <p
                className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-3"
                style={{ fontFamily: 'Syne, ui-sans-serif' }}
              >
                Up next
              </p>
              <UpNextGridWithEdit tasks={upNext} onTaskClick={setEditingTask} />
            </div>
          )}

          <StaleItemsSection tasks={staleTasks} onTaskClick={setEditingTask} />
        </div>

        {/* ── Right column ─────────────────────────────── */}
        <div className="space-y-5">
          <MoodCheckInCard />
          <PeopleToPing />
          <CalendarPreview />
          <PendingSuggestionsCard />

          <div>
            <RightSideLabel>This week</RightSideLabel>
            <div className="space-y-2">
              <StatCard
                label="Tasks completed"
                value={weeklyStats?.tasks_completed ?? '—'}
                sub="this week"
              />
              <StatCard
                label="On time"
                value={weeklyStats ? `${weeklyStats.on_time_rate}%` : '—'}
                sub="completed on time"
              />
              <StatCard
                label="Overdue"
                value={weeklyStats?.tasks_overdue ?? '—'}
                sub="lower is better"
              />
            </div>
            {weeklyStats?.context_breakdown && weeklyStats.context_breakdown.length > 0 && (
              <ContextBreakdown breakdown={weeklyStats.context_breakdown} />
            )}
          </div>
        </div>

      </div>
    </PageWrapper>
    <EditTaskPanel task={editingTask} onClose={() => setEditingTask(null)} />
    </>
  );
}

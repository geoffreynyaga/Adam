import { DUMMY_AI_SUGGESTION, DUMMY_NOW_TASK, DUMMY_UP_NEXT, DUMMY_USER, DUMMY_WEEKLY_METRICS } from '@/data/dummy';
import { motion } from 'framer-motion';
import { useMemo } from 'react';
import type { Task } from '@/types';
import { daysFromNow } from '@/lib/utils';

import { CalendarPreview } from './CalendarPreview';
import { MoodCheckInCard } from '@/components/mood/MoodCheckInCard';
import { NowCard } from '@/components/tasks/NowCard';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { PeopleToPing } from './PeopleToPing';
import { StaleItemsSection } from './StaleItemsSection';
import { StatCard } from '@/components/ui/StatCard';
import { UrgentTaskCard } from '@/components/tasks/UrgentTaskCard';
import { formatMinutes } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';

// ─── Up Next grid — landing-page-style staggered tilt layout ─────────────────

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

function overdueScore(t: Task): number {
  if (!t.deadline) return 0;
  const d = daysFromNow(t.deadline);
  return d < 0 ? Math.abs(d) : 0;
}

function UpNextGrid({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return null;

  const sorted = [...tasks].sort((a, b) => overdueScore(b) - overdueScore(a));

  // Shuffled once on mount — stable for the session, random across page loads.
  const tilts = useMemo(() => shuffle(TILT_POOL), []);

  return (
    <div className="columns-2 md:columns-3 gap-3">
      {sorted.map((task, i) => (
        <motion.div
          key={task.id}
          className="break-inside-avoid mb-5"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: i * 0.07, ease: 'easeOut' }}
        >
          <UrgentTaskCard
            task={task}
            size={i === 0 ? 'large' : 'normal'}
            rotation={tilts[i]}
            isHero={i === 0}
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

export function WarRoom() {
  const navigate = useNavigate();

  return (
    <PageWrapper
      title={`Good morning, ${DUMMY_USER.firstName}.`}
      aiMessage={DUMMY_AI_SUGGESTION.message}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

        {/* ── Main column ──────────────────────────────── */}
        <div className="md:col-span-2 space-y-5">
          {DUMMY_NOW_TASK && (
            <NowCard task={DUMMY_NOW_TASK} onFocus={() => navigate('/ui/focus/')} />
          )}

          <div>
            <p
              className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-3"
              style={{ fontFamily: 'Syne, ui-sans-serif' }}
            >
              Up next
            </p>
            <UpNextGrid tasks={DUMMY_UP_NEXT} />
          </div>

          <StaleItemsSection />
        </div>

        {/* ── Right column ─────────────────────────────── */}
        <div className="space-y-5">
          <MoodCheckInCard />
          <PeopleToPing />
          <CalendarPreview />

          <div>
            <RightSideLabel>This week</RightSideLabel>
            <div className="space-y-2">
              <StatCard
                label="Tasks defeated"
                value={DUMMY_WEEKLY_METRICS.tasksDefeated}
                sub="this week"
              />
              <StatCard
                label="Focus time"
                value={formatMinutes(DUMMY_WEEKLY_METRICS.focusHours * 60)}
                sub="this week"
              />
              <StatCard
                label="EF debt"
                value={`${DUMMY_WEEKLY_METRICS.efDebtScore}%`}
                sub="lower is better"
              />
            </div>
          </div>
        </div>

      </div>
    </PageWrapper>
  );
}

import { DUMMY_AI_SUGGESTION, DUMMY_WEEKLY_METRICS } from '@/data/dummy';

import { CalendarPreview } from './CalendarPreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { MoodCheckInCard } from '@/components/mood/MoodCheckInCard';
import { NowCard } from '@/components/tasks/NowCard';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { PeopleToPing } from './PeopleToPing';
import { StaleItemsSection } from './StaleItemsSection';
import { StatCard } from '@/components/ui/StatCard';
import type { Task } from '@/types';
import { UrgentTaskCard } from '@/components/tasks/UrgentTaskCard';
import { formatMinutes } from '@/lib/utils';
import { getMe } from '@/api/accounts.api';
import { getTasks } from '@/api/tasks.api';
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

function UpNextGrid({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return null;
  const tilts = useMemo(() => shuffle(TILT_POOL), []);

  return (
    <div className="gap-3 columns-1 md:columns-3">
      {tasks.map((task, i) => (
        <motion.div
          key={task.id}
          className="mb-5 break-inside-avoid"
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

function UpNextGridWithEdit({ tasks, onTaskClick }: { tasks: Task[]; onTaskClick: (task: Task) => void }) {
  if (!tasks.length) return null;
  const tilts = useMemo(() => shuffle(TILT_POOL), []);

  return (
    <div className="gap-3 columns-1 md:columns-3">
      {tasks.map((task, i) => (
        <motion.div
          key={task.id}
          className="mb-5 break-inside-avoid"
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

  const staleTasks = tasks.filter(t => t.status === 'stale');
  const orderedActiveTasks = tasks.filter(t => t.status !== 'stale');
  const [nowTask, ...upNext] = orderedActiveTasks;
  const visibleUpNext = upNext.slice(0, 9);

  const greeting = me?.first_name ? `Good morning, ${me.first_name}.` : 'Good morning.';

  return (
    <>
    <PageWrapper
      title={greeting}
      aiMessage={DUMMY_AI_SUGGESTION.message}
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

        {/* ── Main column ──────────────────────────────── */}
        <div className="space-y-5 md:col-span-2">

          {isLoading && (
            <div className="bg-[#111827] rounded-xl p-5 animate-pulse h-40" />
          )}

          {!isLoading && nowTask && (
            <NowCard
              task={nowTask}
              onClick={() => setEditingTask(nowTask)}
              onFocus={() => navigate('/ui/focus/')}
            />
          )}

          {!isLoading && visibleUpNext.length > 0 && (
            <div>
              <p
                className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-3"
                style={{ fontFamily: 'Syne, ui-sans-serif' }}
              >
                Up next
              </p>
              <UpNextGridWithEdit tasks={visibleUpNext} onTaskClick={setEditingTask} />
            </div>
          )}

          <StaleItemsSection tasks={staleTasks} onTaskClick={setEditingTask} />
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
    <EditTaskPanel task={editingTask} onClose={() => setEditingTask(null)} />
    </>
  );
}

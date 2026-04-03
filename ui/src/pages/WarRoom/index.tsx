import { DUMMY_AI_SUGGESTION, DUMMY_NOW_TASK, DUMMY_TOP3, DUMMY_USER, DUMMY_WEEKLY_METRICS } from '@/data/dummy';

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
            <div className="grid grid-cols-2 gap-2">
              {DUMMY_TOP3.map(task => (
                <UrgentTaskCard key={task.id} task={task} />
              ))}
            </div>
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

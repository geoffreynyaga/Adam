import { DUMMY_ACHIEVEMENTS, DUMMY_USER, DUMMY_WEEKLY_METRICS } from '@/data/dummy';

import { AchievementsGrid } from './AchievementsGrid';
import { ChartPlaceholder } from './ChartPlaceholder';
import { DualJobTable } from './DualJobTable';
import { MoodPatternCard } from '@/components/mood/MoodPatternCard';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatCard } from '@/components/ui/StatCard';
import { XPBar } from './XPBar';
import { formatMinutes } from '@/lib/datetime';

export function Metrics() {
  return (
    <PageWrapper title="Metrics" subtitle="How you're doing.">
      <div className="space-y-6">
        <XPBar user={DUMMY_USER} />

        {/* Weekly stats */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Tasks defeated" value={DUMMY_WEEKLY_METRICS.tasksDefeated} sub="this week" />
          <StatCard label="Focus time" value={formatMinutes(DUMMY_WEEKLY_METRICS.focusHours * 60)} sub="this week" />
          <StatCard label="EF debt score" value={`${DUMMY_WEEKLY_METRICS.efDebtScore}%`} sub="lower is better" />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <SectionHeader title="Focus time / day" />
            <ChartPlaceholder label="Focus time chart (coming soon)" />
          </div>
          <div>
            <SectionHeader title="Mood / energy pattern" />
            <MoodPatternCard />
          </div>
        </div>

        {/* Dual job breakdown */}
        <div>
          <SectionHeader title="Dual-job breakdown" />
          <DualJobTable />
        </div>

        {/* Achievements */}
        <div>
          <SectionHeader title="Achievements" />
          <AchievementsGrid achievements={DUMMY_ACHIEVEMENTS} />
        </div>
      </div>
    </PageWrapper>
  );
}

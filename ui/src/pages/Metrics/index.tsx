import { PageWrapper } from '@/components/layout/PageWrapper';
import { StatCard } from '@/components/ui/StatCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { XPBar } from './XPBar';
import { DualJobTable } from './DualJobTable';
import { ChartPlaceholder } from './ChartPlaceholder';
import { AchievementsGrid } from './AchievementsGrid';
import { DUMMY_USER, DUMMY_WEEKLY_METRICS, DUMMY_ACHIEVEMENTS } from '@/data/dummy';
import { formatMinutes } from '@/lib/utils';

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
            <SectionHeader title="Task completion trend" />
            <ChartPlaceholder label="Completion trend chart (coming soon)" />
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

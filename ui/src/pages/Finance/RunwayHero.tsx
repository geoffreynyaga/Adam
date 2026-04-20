import type { FinanceCycle, RunwaySnapshot } from '@/api/finance.api';

interface RunwayHeroProps {
  cycle: FinanceCycle;
  runway: RunwaySnapshot | null;
}

const riskCopy: Record<string, { label: string; tone: string }> = {
  safe: { label: 'On track', tone: 'text-stone-500' },
  watch: { label: 'Watch', tone: 'text-amber-700' },
  red: { label: 'Low runway', tone: 'text-red-700' },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function RunwayHero({ cycle, runway }: RunwayHeroProps) {
  const meta = runway ? riskCopy[runway.risk_state] : null;
  const days = runway ? Math.round(parseFloat(runway.days_of_runway)) : null;
  const burn = runway ? Math.round(parseFloat(runway.rolling_3d_burn_kes) / 3) : null;

  return (
    <div className="rounded-xl border border-stone-200 bg-white px-5 py-5">
      <div className="flex items-end justify-between gap-6 flex-wrap">
        <div>
          <p className="text-xs text-stone-400 uppercase tracking-wide mb-2">
            Day {cycle.day_of_cycle} of cycle
            <span className="ml-2 text-stone-300">
              ({formatDate(cycle.cycle_start_date)} — {formatDate(cycle.cycle_end_date)})
            </span>
          </p>
          <div className="flex items-baseline gap-3">
            <span className="text-4xl font-semibold text-stone-900 tabular-nums">
              {days ?? '—'}
            </span>
            <span className="text-sm text-stone-500">days of runway</span>
          </div>
          {burn !== null && burn > 0 && (
            <p className="text-xs text-stone-400 mt-2">
              3-day average burn: {burn.toLocaleString()} KES / day
            </p>
          )}
        </div>

        <div className="flex flex-col items-end gap-1">
          <span className={`text-sm font-medium ${meta?.tone ?? 'text-stone-400'}`}>
            {meta?.label ?? 'Runway loading'}
          </span>
          {runway?.projected_depletion_date && runway.risk_state !== 'safe' && (
            <p className="text-xs text-stone-500 text-right">
              At current pace, funds deplete around{' '}
              {formatDate(runway.projected_depletion_date)}.
            </p>
          )}
          {runway && (
            <p className="text-xs text-stone-400">
              {runway.days_remaining_in_cycle} days remain in cycle
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

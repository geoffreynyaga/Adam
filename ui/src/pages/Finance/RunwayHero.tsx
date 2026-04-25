import type { ReactNode } from 'react';
import type { FinanceCycle, RunwaySnapshot } from '@/api/finance.api';

interface RunwayHeroProps {
  cycle: FinanceCycle;
  runway: RunwaySnapshot | null;
  actions?: ReactNode;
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

export function RunwayHero({ cycle, runway, actions }: RunwayHeroProps) {
  const meta = runway ? riskCopy[runway.risk_state] : null;
  const days = runway ? Math.round(parseFloat(runway.days_of_runway)) : null;
  const burn = runway ? Math.round(parseFloat(runway.rolling_3d_burn_kes) / 3) : null;

  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-4 md:px-5 md:py-5">
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end md:justify-between md:gap-6">
        <div className="min-w-0">
          <p className="mb-1.5 text-[11px] uppercase tracking-wide text-stone-400 md:mb-2 md:text-xs">
            Day {cycle.day_of_cycle} of cycle
            <span className="ml-1.5 text-stone-300 md:ml-2">
              ({formatDate(cycle.cycle_start_date)} — {formatDate(cycle.cycle_end_date)})
            </span>
          </p>
          <div className="flex items-end gap-2.5 md:items-baseline md:gap-3">
            <span className="text-[2rem] font-semibold leading-none text-stone-900 tabular-nums md:text-4xl">
              {days ?? '—'}
            </span>
            <span className="pb-0.5 text-xs text-stone-500 md:pb-0 md:text-sm">days of runway</span>
          </div>
          {burn !== null && burn > 0 && (
            <p className="mt-1.5 text-[11px] text-stone-400 md:mt-2 md:text-xs">
              3-day average burn: {burn.toLocaleString()} KES / day
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1 md:items-end">
          <span className={`text-sm font-medium ${meta?.tone ?? 'text-stone-400'}`}>
            {meta?.label ?? 'Runway loading'}
          </span>
          {runway?.projected_depletion_date && runway.risk_state !== 'safe' && (
            <p className="max-w-[22rem] text-[11px] text-stone-500 md:text-right md:text-xs">
              At current pace, funds deplete around{' '}
              {formatDate(runway.projected_depletion_date)}.
            </p>
          )}
          {runway && (
            <p className="text-[11px] text-stone-400 md:text-xs">
              {runway.days_remaining_in_cycle} days remain in cycle
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="mt-4 flex flex-wrap gap-2 md:hidden">
          {actions}
        </div>
      )}
    </div>
  );
}

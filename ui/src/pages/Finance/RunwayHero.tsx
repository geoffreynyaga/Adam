import type { FinanceCycle, RunwaySnapshot, Transaction } from '@/api/finance.api';

import type { ReactNode } from 'react';

interface RunwayHeroProps {
  cycle: FinanceCycle;
  runway: RunwaySnapshot | null;
  transactions?: Transaction[];
  actions?: ReactNode;
}

const riskCopy: Record<string, { label: string; tone: string; scribble: string }> = {
  safe: {
    label: 'On track',
    tone: 'text-ink-2',
    scribble: 'keep the rhythm. no heroics needed.',
  },
  watch: {
    label: 'Watch runway',
    tone: 'text-amber-700',
    scribble: 'tighten one soft category for a few days.',
  },
  red: {
    label: 'Low runway',
    tone: 'text-primary',
    scribble: "tighten leisure for 4 days. it's enough.",
  },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function parseKes(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function buildBalanceSeries(cycle: FinanceCycle, transactions: Transaction[] = []) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const cycleStart = new Date(cycle.cycle_start_date);
  cycleStart.setHours(0, 0, 0, 0);
  const start = addDays(today, -13) > cycleStart ? addDays(today, -13) : cycleStart;

  const dailyNet = new Map<string, number>();
  transactions.forEach(tx => {
    if (tx.status === 'voided') return;
    const key = dateKey(new Date(tx.occurred_at));
    const amount = parseKes(tx.amount_kes);
    const signed = tx.direction === 'in' ? amount : -amount;
    dailyNet.set(key, (dailyNet.get(key) ?? 0) + signed);
  });

  let balance = parseKes(cycle.opening_balance_kes);
  for (let day = new Date(cycleStart); day < start; day = addDays(day, 1)) {
    balance += dailyNet.get(dateKey(day)) ?? 0;
  }

  const points: { date: Date; balance: number }[] = [];
  for (let day = new Date(start); day <= today; day = addDays(day, 1)) {
    balance += dailyNet.get(dateKey(day)) ?? 0;
    points.push({ date: new Date(day), balance });
  }

  return points.length > 0 ? points : [{ date: today, balance }];
}

function buildSparkPath(values: number[], width: number, height: number) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => {
    const x = values.length === 1 ? width : (index / (values.length - 1)) * width;
    const y = height - ((value - min) / range) * height;
    return [x, y] as const;
  });
  const path = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const fillPath = `${path} L${width},${height} L0,${height} Z`;
  return { fillPath, path, points };
}

export function RunwayHero({ cycle, runway, transactions = [], actions }: RunwayHeroProps) {
  const meta = runway ? riskCopy[runway.risk_state] : null;
  const daysRaw = runway ? parseFloat(runway.days_of_runway) : null;
  const days = daysRaw !== null && Number.isFinite(daysRaw) ? Math.round(daysRaw) : null;
  const burn = runway ? Math.round(parseKes(runway.rolling_3d_burn_kes) / 3) : null;
  const series = buildBalanceSeries(cycle, transactions);
  const values = series.map(point => point.balance);
  const spark = buildSparkPath(values, 280, 56);
  const lastPoint = spark.points[spark.points.length - 1];
  const currentBalance = runway
    ? parseKes(cycle.opening_balance_kes) + parseKes(runway.total_income_received_kes) - parseKes(runway.total_spent_kes)
    : values[values.length - 1] ?? 0;
  const sign = days !== null && days < 0 ? '−' : null;
  const lastIncome = transactions
    .filter(tx => tx.status !== 'voided' && tx.direction === 'in')
    .sort((left, right) => new Date(right.occurred_at).getTime() - new Date(left.occurred_at).getTime())[0];
  const lastIncomeDays = lastIncome
    ? Math.max(0, Math.floor((Date.now() - new Date(lastIncome.occurred_at).getTime()) / 86_400_000))
    : null;

  return (
    <div className="card-frost relative overflow-hidden rounded-[22px] px-4 py-5 shadow-[0_12px_32px_-22px_rgba(42,36,64,.18)] md:px-7 md:py-6">
      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr_1fr] xl:items-center xl:gap-7">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-mute/50" />
            Day {cycle.day_of_cycle} of cycle
            <span className="rounded-md border border-ink/10 bg-surface-2 px-2 py-0.5 text-[10px] text-ink-2">
              {formatDate(cycle.cycle_start_date)} → {formatDate(cycle.cycle_end_date)}
            </span>
          </p>

          <div className="flex items-center gap-3 mt-4">
            {sign && (
              <span className="text-5xl font-light leading-none text-primary md:text-6xl" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                {sign}
              </span>
            )}
            <span className="text-6xl font-light leading-[0.9] tracking-[-0.03em] text-ink md:text-[88px]" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {days !== null ? Math.abs(days) : '—'}
            </span>
            <span className="my-auto max-w-[8ch] text-sm leading-tight text-ink-2 md:text-[15px]" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              days of runway
            </span>
          </div>

          {burn !== null && burn > 0 && (
            <p className="mt-3 text-xs text-ink-2 md:text-[13px]" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              3-day average burn · <b className="font-medium text-ink">{burn.toLocaleString()} KES / day</b>
              {lastIncomeDays !== null && <> · last income {lastIncomeDays === 0 ? 'today' : `${lastIncomeDays} days ago`}</>}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <svg viewBox="0 0 280 56" preserveAspectRatio="none" className="w-full h-16">
            <defs>
              <linearGradient id="runway-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(232,84,13,.35)" />
                <stop offset="100%" stopColor="rgba(232,84,13,0)" />
              </linearGradient>
            </defs>
            <path d={spark.fillPath} fill="url(#runway-grad)" />
            <path d={spark.path} fill="none" stroke="#D83A2E" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            {lastPoint && <circle cx={lastPoint[0]} cy={lastPoint[1]} r="3" fill="#D83A2E" />}
          </svg>
          <div className="flex justify-between text-[10.5px] font-medium tracking-[0.06em] text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>
            <span>{series.length}d burn</span>
            <span>{Math.max(0, Math.round(currentBalance)).toLocaleString()} KES left</span>
          </div>
        </div>

        <div className="rounded-[14px] border border-primary/20 bg-gradient-to-br from-[#FFE1D2]/85 to-white/50 px-4 py-3.5">
          <div className={`text-[13.5px] font-semibold ${meta?.tone ?? 'text-mute'}`} style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            {meta?.label ?? 'Runway loading'}
          </div>
          {runway?.projected_depletion_date && runway.risk_state !== 'safe' ? (
            <p className="mt-1 text-[13px] leading-6 text-ink-2" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              At current pace, funds deplete around <b className="font-semibold text-primary">{formatDate(runway.projected_depletion_date)}</b>.
            </p>
          ) : (
            <p className="mt-1 text-[13px] leading-6 text-ink-2" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              Current pace fits inside this cycle.
            </p>
          )}
          {runway && (
            <p className="mt-1 text-[10.5px] tracking-[0.06em] text-ink-2" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>
              {runway.days_remaining_in_cycle} days remain in cycle
            </p>
          )}
          <p className="mt-2 text-lg font-medium -rotate-1 text-primary" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            {meta?.scribble ?? 'waiting for the numbers to settle.'}
          </p>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap gap-2 mt-4 md:hidden">
          {actions}
        </div>
      )}
    </div>
  );
}

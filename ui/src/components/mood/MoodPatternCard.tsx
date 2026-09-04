import { useQuery } from '@tanstack/react-query';

import { getLatestBriefing } from '@/api/intelligence.api';
import { getMoodAggregates } from '@/api/mood.api';
import { MOOD_LABEL_OPTIONS } from '@/lib/mood';

const labelMap = Object.fromEntries(MOOD_LABEL_OPTIONS.map(o => [o.value, o.label]));

function avg(values: Array<number | null | undefined>) {
  const numbers = values.filter((v): v is number => typeof v === 'number');
  if (!numbers.length) return null;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

function tone(value: number | null) {
  if (value === null) return 'text-stone-400';
  if (value < 2) return 'text-red-600';
  if (value < 3.5) return 'text-amber-600';
  return 'text-emerald-700';
}

export function MoodPatternCard() {
  const { data: aggregates, isLoading } = useQuery({
    queryKey: ['mood', 'aggregates', 7],
    queryFn: () => getMoodAggregates(7),
  });
  const { data: latestBriefing } = useQuery({
    queryKey: ['intelligence', 'briefings', 'latest'],
    queryFn: getLatestBriefing,
  });

  const dailyMood = aggregates?.daily_mood ?? [];
  const dailyEnergy = aggregates?.daily_energy ?? [];
  const bySource = aggregates?.by_source ?? [];
  const topLabels = aggregates?.top_labels ?? [];

  const moodAvg = avg(dailyMood.map(d => d.avg_score));
  const energyAvg = avg(dailyEnergy.map(d => d.avg_energy));
  const maxSourceCount = Math.max(1, ...bySource.map(s => s.count));

  if (isLoading) {
    return (
      <div className="rounded-xl border border-stone-200 bg-surface p-5">
        <p className="text-sm text-stone-400">Loading...</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-stone-900">Mood pattern</p>
          <p className="mt-1 text-xs text-stone-500">Seven-day signal from check-ins.</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Avg Mood</p>
          <p className={`mt-1 text-2xl font-semibold ${tone(moodAvg)}`}>{moodAvg === null ? '-' : moodAvg.toFixed(1)}</p>
        </div>
        <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Avg Energy</p>
          <p className={`mt-1 text-2xl font-semibold ${tone(energyAvg)}`}>{energyAvg === null ? '-' : energyAvg.toFixed(1)}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <p className="mb-2 text-[11px] font-medium text-stone-600">Daily mood</p>
          <div className="flex h-16 items-end gap-1.5 rounded-md border border-stone-100 px-2 py-2">
            {dailyMood.length ? dailyMood.map((point, idx) => (
              <div
                key={`${point.date}-${idx}`}
                className="w-3 rounded-sm bg-stone-700"
                style={{ height: `${Math.max(8, ((point.avg_score ?? 0) / 5) * 100)}%` }}
                title={`${point.date}: ${point.avg_score ?? '-'} (${point.count})`}
              />
            )) : <p className="text-xs text-stone-400">No mood data.</p>}
          </div>
        </div>
        <div>
          <p className="mb-2 text-[11px] font-medium text-stone-600">Daily energy</p>
          <div className="flex h-16 items-end gap-1.5 rounded-md border border-stone-100 px-2 py-2">
            {dailyEnergy.length ? dailyEnergy.map((point, idx) => (
              <div
                key={`${point.date}-${idx}`}
                className="w-3 rounded-sm bg-stone-500"
                style={{ height: `${Math.max(8, ((point.avg_energy ?? 0) / 5) * 100)}%` }}
                title={`${point.date}: ${point.avg_energy ?? '-'} (${point.count})`}
              />
            )) : <p className="text-xs text-stone-400">No energy data.</p>}
          </div>
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-2 text-xs font-medium text-stone-700">Source comparison</p>
        <div className="space-y-2">
          {bySource.map(source => (
            <div key={source.source} className="grid grid-cols-[86px_1fr_auto] items-center gap-2">
              <span className="text-xs text-stone-600 capitalize">{source.source.replace('_', ' ')}</span>
              <div className="h-2 rounded-full bg-stone-100">
                <div
                  className="h-2 rounded-full bg-stone-600"
                  style={{ width: `${(source.count / maxSourceCount) * 100}%` }}
                />
              </div>
              <span className="text-xs text-stone-500">{source.count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-stone-200 bg-stone-50 p-3">
        <p className="text-xs font-medium text-stone-700">Top labels + latest AI read</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {topLabels.length ? topLabels.map(item => (
            <span key={item.label} className="rounded-full border border-stone-200 bg-surface px-2 py-0.5 text-[11px] text-stone-600">
              {labelMap[item.label] ?? item.label} x{item.count}
            </span>
          )) : <span className="text-xs text-stone-400">No labels logged.</span>}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-stone-700">
          {latestBriefing?.mood_summary || 'No briefing mood summary yet.'}
        </p>
      </div>
    </div>
  );
}

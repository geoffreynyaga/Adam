import {
  MOOD_FACTOR_OPTIONS,
  formatLoggedAt,
  formatMoodTime,
  getAverageMood,
  getMoodEntries,
  getMoodMeta,
  subscribeToMoodEntries,
} from '@/lib/mood';
import { useEffect, useMemo, useState } from 'react';

import { MoodEntry } from '@/types';

const factorLabelMap = Object.fromEntries(
  MOOD_FACTOR_OPTIONS.map(option => [option.value, option.label])
);

function MoodBar({ entry }: { entry: MoodEntry }) {
  const meta = getMoodMeta(entry.score);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex h-28 w-10 items-end justify-center rounded-full bg-stone-100 px-1.5 py-1.5">
        <div
          className="w-full rounded-full"
          style={{
            height: `${Math.max(14, ((entry.score + 1) / 6) * 100)}%`,
            background: `linear-gradient(180deg, ${meta.color}BB, ${meta.color})`,
          }}
        />
      </div>
      <div className="text-center">
        <p className="text-[10px] font-semibold text-stone-700">{entry.score}</p>
        <p className="text-[10px] text-stone-400 whitespace-nowrap">{formatMoodTime(entry)}</p>
      </div>
    </div>
  );
}

export function MoodPatternCard() {
  const [entries, setEntries] = useState<MoodEntry[]>(() => getMoodEntries());

  useEffect(() => subscribeToMoodEntries(() => setEntries(getMoodEntries())), []);

  const recentEntries = useMemo(() => entries.slice(0, 6).reverse(), [entries]);
  const averageMood = useMemo(() => getAverageMood(entries.slice(0, 7)), [entries]);
  const latest = entries[0];

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-stone-900">Mood pattern</p>
          <p className="mt-1 text-xs text-stone-400">Recent check-ins, comments, and time windows.</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-medium uppercase tracking-wide text-stone-400">7-day avg</p>
          <p className="text-2xl font-semibold text-stone-900">{averageMood.toFixed(1)}</p>
        </div>
      </div>

      <div className="mt-5 flex items-end justify-between gap-3 overflow-x-auto pb-1">
        {recentEntries.map(entry => (
          <MoodBar key={entry.id} entry={entry} />
        ))}
      </div>

      {latest && (
        <div className="mt-5 rounded-lg border border-stone-100 bg-stone-50 px-4 py-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-stone-700">Latest reflection</p>
              <p className="mt-1 text-xs text-stone-400">{formatLoggedAt(latest.loggedAt)}</p>
            </div>
            <span className="text-xs font-semibold" style={{ color: getMoodMeta(latest.score).color }}>
              {getMoodMeta(latest.score).label}
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-stone-700">
            {latest.note || 'No note added. The score stands on its own.'}
          </p>
          {latest.factors.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {latest.factors.map(factor => (
                <span
                  key={factor}
                  className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] text-stone-500"
                >
                  {factorLabelMap[factor]}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
import {
  HOUR_OPTIONS,
  MOOD_FACTOR_OPTIONS,
  formatLoggedMoment,
  formatMoodTime,
  getMoodEntries,
  getMoodMeta,
  saveMoodEntry,
  subscribeToMoodEntries,
} from '@/lib/mood';
import { MoodCaptureMode, MoodEntry, MoodFactor, MoodScore } from '@/types';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/Button';

function ModeToggle({ mode, onChange }: { mode: MoodCaptureMode; onChange: (mode: MoodCaptureMode) => void }) {
  return (
    <div className="inline-flex items-center rounded-full bg-stone-100 p-0.5">
      {[
        { key: 'now', label: 'Now' },
        { key: 'range', label: 'Window' },
      ].map(option => (
        <button
          key={option.key}
          onClick={() => onChange(option.key as MoodCaptureMode)}
          className={`px-3 py-1 text-[11px] font-medium rounded-full transition-colors ${
            mode === option.key ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ScoreButton({ score, selected, onSelect }: { score: MoodScore; selected: boolean; onSelect: (score: MoodScore) => void }) {
  const meta = getMoodMeta(score);

  return (
    <button
      onClick={() => onSelect(score)}
      className="flex flex-col items-center gap-2 group"
      aria-label={`Mood ${score}: ${meta.label}`}
    >
      <div
        className={`relative flex h-12 w-12 items-center justify-center rounded-full border transition-all ${
          selected ? 'scale-105 border-stone-300 shadow-sm' : 'border-stone-200 bg-white hover:border-stone-300'
        }`}
        style={{
          background: selected
            ? `radial-gradient(circle at 50% 35%, ${meta.color}22, #FFFFFF 72%)`
            : '#FFFFFF',
          boxShadow: selected ? `0 0 0 6px ${meta.color}12` : undefined,
        }}
      >
        <span className="text-sm font-semibold text-stone-900">{score}</span>
      </div>
      <span className={`text-[10px] ${selected ? 'text-stone-700' : 'text-stone-400'}`}>{meta.label}</span>
    </button>
  );
}

export function MoodCheckInCard() {
  const [entries, setEntries] = useState<MoodEntry[]>(() => getMoodEntries());
  const [score, setScore] = useState<MoodScore>(3);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<MoodCaptureMode>('now');
  const [factors, setFactors] = useState<MoodFactor[]>([]);
  const [startHour, setStartHour] = useState('09:00');
  const [endHour, setEndHour] = useState('11:00');

  useEffect(() => subscribeToMoodEntries(() => setEntries(getMoodEntries())), []);

  const selectedMeta = useMemo(() => getMoodMeta(score), [score]);
  const latestEntry = entries[0];

  function handleSave() {
    const now = new Date();
    const entry: MoodEntry = {
      id: `mood-${Date.now()}`,
      score,
      note: note.trim() || undefined,
      factors,
      loggedAt: now.toISOString(),
      mode,
      periodLabel:
        mode === 'now'
          ? `Now · ${formatLoggedMoment(now.toISOString())}`
          : `${startHour}–${endHour}`,
      startHour: mode === 'range' ? startHour : undefined,
      endHour: mode === 'range' ? endHour : undefined,
    };

    saveMoodEntry(entry);
    setNote('');
    setFactors([]);
    setMode('now');
  }

  function toggleFactor(factor: MoodFactor) {
    setFactors(prev =>
      prev.includes(factor)
        ? prev.filter(value => value !== factor)
        : [...prev, factor]
    );
  }

  return (
    <div className="p-5 bg-white border rounded-xl border-stone-200">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p
            className="text-[10px] font-bold uppercase tracking-widest text-[#EA580C]"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
          >
            Mood check-in
          </p>
          <p
            className="mt-2 text-base leading-snug text-stone-900"
            style={{ fontFamily: 'Fraunces, ui-serif', fontWeight: 400 }}
          >
            How is the day sitting in your body?
          </p>
          <p className="mt-1 text-xs text-stone-400">Log the feeling, not the performance.</p>
        </div>
        <ModeToggle mode={mode} onChange={setMode} />
      </div>

      <div className="px-4 py-5 mt-5 border rounded-2xl border-stone-100 bg-stone-50">
        <div
          className="flex items-center justify-center w-20 h-20 mx-auto mb-5 border rounded-full border-stone-200"
          style={{
            background: `radial-gradient(circle at 50% 35%, ${selectedMeta.color}22, #FFFFFF 68%)`,
            boxShadow: `0 0 0 10px ${selectedMeta.color}10`,
          }}
        >
          <span className="text-2xl font-semibold text-stone-900">{score}</span>
        </div>

        <div className="flex items-start justify-between gap-2">
          {[0, 1, 2, 3, 4, 5].map(value => (
            <ScoreButton
              key={value}
              score={value as MoodScore}
              selected={score === value}
              onSelect={setScore}
            />
          ))}
        </div>

        <p className="mt-4 text-xs text-center" style={{ color: selectedMeta.color }}>
          {selectedMeta.hint}
        </p>
      </div>

      <div className="grid gap-3 mt-4 md:grid-cols-2">
        {mode === 'now' ? (
          null
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-stone-400">Start</span>
              <select
                value={startHour}
                onChange={event => setStartHour(event.target.value)}
                className="h-11 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-700 outline-none focus:border-[#EA580C]"
              >
                {HOUR_OPTIONS.map(option => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-stone-400">End</span>
              <select
                value={endHour}
                onChange={event => setEndHour(event.target.value)}
                className="h-11 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-700 outline-none focus:border-[#EA580C]"
              >
                {HOUR_OPTIONS.map(option => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>

      <div className="mt-3">
        <span className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-stone-400">What is shaping it?</span>
        <div className="flex flex-wrap gap-2">
          {MOOD_FACTOR_OPTIONS.map(option => {
            const selected = factors.includes(option.value);
            return (
              <button
                key={option.value}
                onClick={() => toggleFactor(option.value)}
                className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  selected
                    ? 'border-orange-200 bg-orange-50 text-[#EA580C]'
                    : 'border-stone-200 bg-white text-stone-500 hover:border-stone-300'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="block mt-3">
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-stone-400">Comment</span>
        <textarea
          value={note}
          onChange={event => setNote(event.target.value)}
          placeholder="Optional. A sentence is enough."
          rows={3}
          className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-[#EA580C]"
        />
      </label>

      <div className="flex items-center justify-between gap-3 mt-4">
        <div className="min-w-0">
          {latestEntry ? (
            <p className="text-xs truncate text-stone-400">
              Latest: {formatMoodTime(latestEntry)} · {getMoodMeta(latestEntry.score).label.toLowerCase()}
            </p>
          ) : (
            <p className="text-xs text-stone-400">No check-ins yet.</p>
          )}
        </div>
        <Button size="sm" onClick={handleSave}>Save check-in</Button>
      </div>
    </div>
  );
}
import { AnimatePresence, motion } from 'framer-motion';
import {
  HOUR_OPTIONS,
  MOOD_LABEL_OPTIONS,
  formatMoodTime,
  getEnergyMeta,
  getMoodMeta,
  hourToIso,
  useCreateMood,
  useMoods,
} from '@/lib/mood';
import { MoodLabel, MoodScore } from '@/types';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';

function MoodPulse() {
  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 100 100"
      className="mood-pulse"
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="22" fill="#EA580C" className="mood-pulse-core" />
      <circle cx="50" cy="50" r="22" fill="none" stroke="#EA580C" strokeWidth="2.5" className="mood-pulse-ring" />
      <path
        d="M39 48c0-4.3 3.1-7.3 7-7.3 2.2 0 4.1 1.1 5.2 2.8 1.1-1.7 3-2.8 5.2-2.8 3.9 0 7 3 7 7.3 0 7.4-12.2 14.2-12.2 14.2S39 55.4 39 48Z"
        fill="#FFF7ED"
      />
    </svg>
  );
}

// ─── Score picker ─────────────────────────────────────────────────────────────

function ScoreButton({ score, selected, onSelect }: { score: MoodScore; selected: boolean; onSelect: (score: MoodScore) => void }) {
  const meta = getMoodMeta(score);
  return (
    <button
      onClick={() => onSelect(score)}
      className="flex flex-col items-center gap-1.5 group"
      aria-label={`Mood ${score}: ${meta.label}`}
    >
      <div
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-all ${
          selected ? 'scale-105 border-stone-300 shadow-sm' : 'border-stone-200 bg-white hover:border-stone-300'
        }`}
        style={{
          background: selected ? `radial-gradient(circle at 50% 35%, ${meta.color}22, #FFFFFF 72%)` : '#FFFFFF',
          boxShadow: selected ? `0 0 0 5px ${meta.color}12` : undefined,
        }}
      >
        <span className="text-xs font-semibold text-stone-900">{score}</span>
      </div>
      <span className={`text-[10px] ${selected ? 'text-ink' : 'text-ink-2'}`}>{meta.label}</span>
    </button>
  );
}

// ─── Energy picker (same shape, different color) ──────────────────────────────

function EnergyButton({ value, selected, onSelect }: { value: number; selected: boolean; onSelect: (v: number) => void }) {
  const meta = getEnergyMeta(value);
  return (
    <button
      onClick={() => onSelect(value)}
      className="flex flex-col items-center gap-1.5 group"
      aria-label={`Energy ${value}: ${meta.label}`}
    >
      <div
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-all ${
          selected
            ? 'scale-105 border-stone-400 bg-stone-100 shadow-sm'
            : 'border-stone-200 bg-white hover:border-stone-300'
        }`}
      >
        <span className="text-xs font-semibold text-stone-700">{value}</span>
      </div>
      <span className={`text-[10px] ${selected ? 'text-ink' : 'text-ink-2'}`}>{meta.label}</span>
    </button>
  );
}

// ─── Main card ────────────────────────────────────────────────────────────────

type CardState = 'idle' | 'form' | 'done';

interface MoodCheckInCardProps {
  // When set, the mood is attached to the given focus session.
  // role and sourceKind override the defaults ('standalone' / 'manual_ui').
  focusSessionId?: number;
  role?: string;
  sourceKind?: string;
  // Called after a successful save. Use to close a modal that wraps this card.
  onSaved?: () => void;
  // Start the card directly in form state (e.g. when embedded in a sheet).
  initialState?: CardState;
}

export function MoodCheckInCard({
  focusSessionId,
  role,
  sourceKind,
  onSaved,
  initialState = 'idle',
}: MoodCheckInCardProps = {}) {
  const [cardState, setCardState] = useState<CardState>(initialState);

  const { data: entries = [] } = useMoods();
  const createMood = useCreateMood();

  const [score, setScore] = useState<MoodScore>(3);
  const [energy, setEnergy] = useState<number>(3);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'now' | 'range'>('now');
  const [labels, setLabels] = useState<MoodLabel[]>([]);
  const [startHour, setStartHour] = useState('09:00');
  const [endHour, setEndHour] = useState('11:00');

  const selectedMeta = getMoodMeta(score);
  const latestEntry = entries[0];

  function handleSave() {
    const now = new Date();
    createMood.mutate(
      {
        score,
        energy,
        labels,
        note: note.trim() || undefined,
        mode: mode === 'now' ? 'point' : 'range',
        range_start: mode === 'range' ? hourToIso(startHour, now) : null,
        range_end:   mode === 'range' ? hourToIso(endHour, now)   : null,
        role: role ?? 'standalone',
        source_kind: sourceKind ?? 'manual_ui',
        focus_session: focusSessionId ?? null,
        captured_at: now.toISOString(),
      },
      {
        onSuccess: () => {
          setNote('');
          setLabels([]);
          setMode('now');
          if (onSaved) {
            onSaved();
          } else {
            setCardState('done');
          }
        },
      }
    );
  }

  function toggleLabel(label: MoodLabel) {
    setLabels(prev =>
      prev.includes(label) ? prev.filter(l => l !== label) : [...prev, label]
    );
  }

  return (
    <div
      className="relative overflow-hidden border border-ink/10 rounded-[18px]"
      style={{
        background:
          'linear-gradient(160deg, rgba(251,228,210,.95), rgba(247,201,168,.4) 60%, rgba(255,255,255,.55))',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        boxShadow: '0 16px 40px -24px rgba(232,84,13,.35)',
      }}
    >
      <AnimatePresence mode="wait">

        {cardState !== 'form' && (
          <motion.div
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex items-center justify-between gap-3 px-5 py-4"
          >
            <div className="min-w-0">
              <p
                className="text-[10px] font-bold uppercase tracking-widest text-[#EA580C]"
                style={{ fontFamily: 'Syne, ui-sans-serif' }}
              >
                Mood check-in
              </p>
              {latestEntry && (
                <p className="text-xs text-stone-400 mt-0.5 truncate">
                  Last: {formatMoodTime(latestEntry)} · {latestEntry.score !== null ? getMoodMeta(latestEntry.score).label.toLowerCase() : 'logged'}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <MoodPulse />
              <Button size="sm" onClick={() => setCardState('form')}>
                Check in
              </Button>
            </div>
          </motion.div>
        )}

        {cardState === 'form' && (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="px-5 pb-5 space-y-4"
          >
            <div className="flex items-center justify-between pt-4">
              <p
                className="text-[10px] font-bold uppercase tracking-widest text-[#EA580C]"
                style={{ fontFamily: 'Syne, ui-sans-serif' }}
              >
                Mood check-in
              </p>
              <button
                onClick={() => setCardState('idle')}
                className="text-xs text-ink-2 hover:text-ink transition-colors"
              >
                Cancel
              </button>
            </div>

            {/* Mood score row */}
            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-ink-2">Mood</span>
              <div className="flex items-start justify-between gap-1">
                {[0, 1, 2, 3, 4, 5].map(v => (
                  <ScoreButton key={v} score={v as MoodScore} selected={score === v} onSelect={setScore} />
                ))}
              </div>
              <p className="text-xs text-center mt-2" style={{ color: selectedMeta.color }}>
                {selectedMeta.hint}
              </p>
            </div>

            <div>
              <span
                className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-ink-2"
                title="How activated, not how good"
              >
                Energy
                <span className="ml-1 normal-case font-normal text-ink-2/70">Low/calm to High/wired</span>
              </span>
              <div className="flex items-start justify-between gap-1">
                {[0, 1, 2, 3, 4, 5].map(v => (
                  <EnergyButton key={v} value={v} selected={energy === v} onSelect={setEnergy} />
                ))}
              </div>
            </div>

            {/* Mode toggle */}
            <div className="inline-flex items-center rounded-full bg-stone-100 p-0.5">
              {(['now', 'range'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`px-3 py-1 text-[11px] font-medium rounded-full transition-colors ${
                    mode === m ? 'bg-white text-ink shadow-sm' : 'text-ink-2'
                  }`}
                >
                  {m === 'now' ? 'Now' : 'Window'}
                </button>
              ))}
            </div>

            {mode === 'range' && (
              <div className="grid grid-cols-2 gap-3">
                {([['Start', startHour, setStartHour], ['End', endHour, setEndHour]] as const).map(([label, val, setter]) => (
                  <label key={label} className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-2">{label}</span>
                    <select
                      value={val}
                      onChange={e => setter(e.target.value)}
                      className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-700 outline-none focus:border-[#EA580C]"
                    >
                      {HOUR_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            )}

            {/* Labels */}
            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-ink-2">What is shaping it?</span>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_LABEL_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => toggleLabel(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      labels.includes(opt.value)
                        ? 'border-orange-200 bg-orange-50 text-[#EA580C]'
                        : 'border-ink/15 bg-white/80 text-ink-2 hover:border-ink/30'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Optional note. A sentence is enough."
              rows={2}
              className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#EA580C] resize-none"
            />

            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={handleSave}
                className="flex-1"
                disabled={createMood.isPending}
              >
                {createMood.isPending ? 'Saving...' : 'Save check-in'}
              </Button>
            </div>

            {createMood.isError && (
              <p className="text-xs text-red-500">Save failed. Check your connection and try again.</p>
            )}
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}

import { AnimatePresence, motion } from 'framer-motion';
import {
  HOUR_OPTIONS,
  MOOD_LABEL_OPTIONS,
  formatLoggedMoment,
  formatMoodTime,
  getEnergyMeta,
  getMoodMeta,
  hourToIso,
  useCreateMood,
  useMoods,
} from '@/lib/mood';
import { MoodLabel, MoodScore } from '@/types';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Player } from '@lottiefiles/react-lottie-player';
import { resolveStaticAssetUrl } from '@/utils';

const LOTTIE_URL = resolveStaticAssetUrl('/static/ui/lottie/feeling.json');
const REPLAY_PAUSE_MS = 5000;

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
      <span className={`text-[10px] ${selected ? 'text-stone-700' : 'text-stone-400'}`}>{meta.label}</span>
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
      <span className={`text-[10px] ${selected ? 'text-stone-600' : 'text-stone-400'}`}>{meta.label}</span>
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
  const [animPlaying, setAnimPlaying] = useState(false);

  const { data: entries = [] } = useMoods();
  const createMood = useCreateMood();

  const [score, setScore] = useState<MoodScore>(3);
  const [energy, setEnergy] = useState<number>(3);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'now' | 'range'>('now');
  const [labels, setLabels] = useState<MoodLabel[]>([]);
  const [startHour, setStartHour] = useState('09:00');
  const [endHour, setEndHour] = useState('11:00');

  const playerRef = useRef<Player>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const selectedMeta = getMoodMeta(score);
  const latestEntry = entries[0];

  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  function startReplayLoop() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    playerRef.current?.play();
    intervalRef.current = setInterval(() => {
      playerRef.current?.stop();
      playerRef.current?.play();
    }, REPLAY_PAUSE_MS);
  }

  function handlePlayerReady() {
    setAnimPlaying(true);
    startReplayLoop();
  }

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
            startReplayLoop();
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
    <div className="overflow-hidden bg-white border border-stone-200 rounded-xl">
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
              <Player
                ref={playerRef}
                src={LOTTIE_URL}
                style={{ width: '64px', height: '64px' }}
                autoplay={true}
                loop={false}
                keepLastFrame
                onEvent={event => { if (event === 'load') handlePlayerReady(); }}
              />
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
                className="text-xs text-stone-400 hover:text-stone-600 transition-colors"
              >
                Cancel
              </button>
            </div>

            {/* Mood score row */}
            <div>
              <span className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-stone-400">Mood</span>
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
                className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-stone-400"
                title="How activated, not how good"
              >
                Energy
                <span className="ml-1 normal-case font-normal text-stone-300">Low/calm to High/wired</span>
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
                    mode === m ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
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
                    <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-stone-400">{label}</span>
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
              <span className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-stone-400">What is shaping it?</span>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_LABEL_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => toggleLabel(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      labels.includes(opt.value)
                        ? 'border-orange-200 bg-orange-50 text-[#EA580C]'
                        : 'border-stone-200 bg-white text-stone-500 hover:border-stone-300'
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

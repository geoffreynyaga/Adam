import { AnimatePresence, motion } from 'framer-motion';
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
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveStaticAssetUrl } from '@/utils';

import { Button } from '@/components/ui/Button';
import { Player } from '@lottiefiles/react-lottie-player';

const LOTTIE_URL = resolveStaticAssetUrl('/static/ui/lottie/feeling.json');

// Pause between replays (ms) — animation plays, then waits this long before playing again.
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

// ─── Main card ────────────────────────────────────────────────────────────────

type CardState = 'idle' | 'form' | 'done';

export function MoodCheckInCard() {
  const [cardState, setCardState] = useState<CardState>('idle');
  const [animPlaying, setAnimPlaying] = useState(false);
  const [entries, setEntries] = useState<MoodEntry[]>(() => getMoodEntries());

  // Form state
  const [score, setScore] = useState<MoodScore>(3);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<MoodCaptureMode>('now');
  const [factors, setFactors] = useState<MoodFactor[]>([]);
  const [startHour, setStartHour] = useState('09:00');
  const [endHour, setEndHour] = useState('11:00');

  const playerRef = useRef<Player>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => subscribeToMoodEntries(() => setEntries(getMoodEntries())), []);

  // Clean up interval on unmount.
  useEffect(() => () => { if (intervalRef.current) clearInterval(intervalRef.current); }, []);

  const selectedMeta = useMemo(() => getMoodMeta(score), [score]);
  const latestEntry = entries[0];

  function startReplayLoop() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    playerRef.current?.play();
    intervalRef.current = setInterval(() => {
      playerRef.current?.stop();
      playerRef.current?.play();
    }, REPLAY_PAUSE_MS);
  }

  // Called by Player once the animation JSON is loaded and ready.
  function handlePlayerReady() {
    setAnimPlaying(true);
    startReplayLoop();
  }

  function handleSave() {
    const now = new Date();
    const entry: MoodEntry = {
      id: `mood-${Date.now()}`,
      score,
      note: note.trim() || undefined,
      factors,
      loggedAt: now.toISOString(),
      mode,
      periodLabel: mode === 'now'
        ? `Now · ${formatLoggedMoment(now.toISOString())}`
        : `${startHour}–${endHour}`,
      startHour: mode === 'range' ? startHour : undefined,
      endHour: mode === 'range' ? endHour : undefined,
    };
    saveMoodEntry(entry);
    setNote('');
    setFactors([]);
    setMode('now');
    setCardState('done');
    startReplayLoop();
  }

  function toggleFactor(factor: MoodFactor) {
    setFactors(prev =>
      prev.includes(factor) ? prev.filter(f => f !== factor) : [...prev, factor]
    );
  }

  return (
    <div className="overflow-hidden bg-white border border-stone-200 rounded-xl">

      <AnimatePresence mode="wait">

        {/* ── Idle / done — compact single row ────────────────────── */}
        {cardState !== 'form' && (
          <motion.div
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex items-center justify-between gap-3 px-5 py-4"
          >
            {/* Left: label + last entry */}
            <div className="min-w-0">
              <p
                className="text-[10px] font-bold uppercase tracking-widest text-[#EA580C]"
                style={{ fontFamily: 'Syne, ui-sans-serif' }}
              >
                Mood check-in
              </p>
              {latestEntry && (
                <p className="text-xs text-stone-400 mt-0.5 truncate">
                  Last: {formatMoodTime(latestEntry)} · {getMoodMeta(latestEntry.score).label.toLowerCase()}
                </p>
              )}
            </div>

            {/* Right: animation + button */}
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

        {/* Form */}
        {cardState === 'form' && (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="px-5 pb-5 space-y-4"
          >
            {/* Form header */}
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

            {/* Score row */}
            <div className="flex items-start justify-between gap-1 pt-1">
              {[0, 1, 2, 3, 4, 5].map(v => (
                <ScoreButton key={v} score={v as MoodScore} selected={score === v} onSelect={setScore} />
              ))}
            </div>

            <p className="text-xs text-center" style={{ color: selectedMeta.color }}>
              {selectedMeta.hint}
            </p>

            {/* Mode toggle */}
            <div className="inline-flex items-center rounded-full bg-stone-100 p-0.5">
              {(['now', 'range'] as MoodCaptureMode[]).map(m => (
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

            {/* Time range */}
            {mode === 'range' && (
              <div className="grid grid-cols-2 gap-3">
                {[['Start', startHour, setStartHour], ['End', endHour, setEndHour]].map(([label, val, setter]) => (
                  <label key={label as string} className="block">
                    <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-stone-400">{label as string}</span>
                    <select
                      value={val as string}
                      onChange={e => (setter as (v: string) => void)(e.target.value)}
                      className="h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-700 outline-none focus:border-[#EA580C]"
                    >
                      {HOUR_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            )}

            {/* Factors */}
            <div>
              <span className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-stone-400">What's shaping it?</span>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_FACTOR_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => toggleFactor(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      factors.includes(opt.value)
                        ? 'border-orange-200 bg-orange-50 text-[#EA580C]'
                        : 'border-stone-200 bg-white text-stone-500 hover:border-stone-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Note */}
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Optional note. A sentence is enough."
              rows={2}
              className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#EA580C] resize-none"
            />

            {/* Actions */}
            <div className="flex gap-2">
              <Button size="sm" onClick={handleSave} className="flex-1">Save check-in</Button>
            </div>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}

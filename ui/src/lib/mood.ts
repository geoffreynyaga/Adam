import { MoodEntry, MoodFactor, MoodScore } from '@/types';

import { DUMMY_MOOD_ENTRIES } from '@/data/dummy';

const STORAGE_KEY = 'adam:mood-entries';
const UPDATE_EVENT = 'adam:mood-updated';

export const HOUR_OPTIONS = [
  '05:00', '06:00', '07:00', '08:00', '09:00', '10:00',
  '11:00', '12:00', '13:00', '14:00', '15:00', '16:00',
  '17:00', '18:00', '19:00', '20:00', '21:00', '22:00',
];

export const MOOD_FACTOR_OPTIONS: Array<{ value: MoodFactor; label: string }> = [
  { value: 'burnout', label: 'Burnout' },
  { value: 'imbalance', label: 'Excess imbalance' },
  { value: 'crash_out', label: 'Crash out' },
  { value: 'lack_of_sleep', label: 'Lack of sleep' },
  { value: 'anxious', label: 'Anxious' },
  { value: 'restless', label: 'Restless' },
  { value: 'overstimulated', label: 'Overstimulated' },
  { value: 'lonely', label: 'Lonely' },
  { value: 'clear', label: 'Clear' },
  { value: 'grounded', label: 'Grounded' },
];

export function getMoodEntries(): MoodEntry[] {
  if (typeof window === 'undefined') {
    return DUMMY_MOOD_ENTRIES;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DUMMY_MOOD_ENTRIES;
    }

    const parsed = JSON.parse(raw) as MoodEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DUMMY_MOOD_ENTRIES;
    }

    return parsed;
  } catch {
    return DUMMY_MOOD_ENTRIES;
  }
}

function setMoodEntries(entries: MoodEntry[]) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}

export function saveMoodEntry(entry: MoodEntry) {
  const next = [entry, ...getMoodEntries()].slice(0, 30);
  setMoodEntries(next);
}

export function subscribeToMoodEntries(onChange: () => void) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handler = () => onChange();
  window.addEventListener(UPDATE_EVENT, handler);
  window.addEventListener('storage', handler);

  return () => {
    window.removeEventListener(UPDATE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function formatMoodTime(entry: MoodEntry) {
  if (entry.mode === 'range' && entry.startHour && entry.endHour) {
    return `${entry.startHour}–${entry.endHour}`;
  }

  return entry.periodLabel;
}

export function formatLoggedAt(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatLoggedMoment(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getMoodMeta(score: MoodScore) {
  const meta: Record<MoodScore, { label: string; hint: string; color: string }> = {
    0: { label: 'Empty', hint: 'Needs gentleness and less load.', color: '#9F1239' },
    1: { label: 'Low', hint: 'Protect attention and keep asks small.', color: '#DC2626' },
    2: { label: 'Fragile', hint: 'Momentum is possible, but lightly.', color: '#D97706' },
    3: { label: 'Steady', hint: 'Good for normal work and routine.', color: '#6B7280' },
    4: { label: 'Clear', hint: 'Good window for deeper focus.', color: '#0F766E' },
    5: { label: 'Bright', hint: 'Use it for bold or complex work.', color: '#16A34A' },
  };

  return meta[score];
}

export function getAverageMood(entries: MoodEntry[]) {
  if (entries.length === 0) {
    return 0;
  }

  const total = entries.reduce((sum, entry) => sum + entry.score, 0);
  return total / entries.length;
}

export function getDefaultPeriodLabel(date = new Date()) {
  const hour = date.getHours();

  if (hour < 8) return 'Early morning';
  if (hour < 12) return 'Morning';
  if (hour < 15) return 'Midday';
  if (hour < 18) return 'Afternoon';
  if (hour < 21) return 'Evening';
  return 'Late night';
}
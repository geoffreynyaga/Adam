import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  CreateMoodPayload,
  MoodAggregates,
  createMood,
  getMoodAggregates,
  getMoodTimeline,
  listMoods,
} from '@/api/mood.api';
import type { MoodEntry, MoodLabel, MoodScore } from '@/types';

// ─── Display config ───────────────────────────────────────────────────────────

export const HOUR_OPTIONS = [
  '05:00', '06:00', '07:00', '08:00', '09:00', '10:00',
  '11:00', '12:00', '13:00', '14:00', '15:00', '16:00',
  '17:00', '18:00', '19:00', '20:00', '21:00', '22:00',
];

export const MOOD_LABEL_OPTIONS: Array<{ value: MoodLabel; label: string }> = [
  { value: 'burnout',       label: 'Burnout' },
  { value: 'anxious',       label: 'Anxious' },
  { value: 'restless',      label: 'Restless' },
  { value: 'overstimulated', label: 'Overstimulated' },
  { value: 'lonely',        label: 'Lonely' },
  { value: 'tired',         label: 'Tired' },
  { value: 'hungry',        label: 'Hungry' },
  { value: 'procrastinating', label: 'Procrastinating' },
  { value: 'hyperfocused',  label: 'Hyperfocused' },
  { value: 'rejected',      label: 'Rejected' },
  { value: 'criticized',    label: 'Criticized' },
  { value: 'dismissed',     label: 'Dismissed' },
  { value: 'angry',         label: 'Angry' },
  { value: 'sad',           label: 'Sad' },
  { value: 'guilty',        label: 'Guilty' },
  { value: 'ashamed',       label: 'Ashamed' },
  { value: 'clear',         label: 'Clear' },
  { value: 'grounded',      label: 'Grounded' },
  { value: 'appreciated',   label: 'Appreciated' },
  { value: 'happy',         label: 'Happy' },
  { value: 'celebratory',   label: 'Celebratory' },
];

// Keep for backwards compat with any component still reading MOOD_FACTOR_OPTIONS
export const MOOD_FACTOR_OPTIONS = MOOD_LABEL_OPTIONS;

export function getMoodMeta(score: MoodScore) {
  const meta: Record<MoodScore, { label: string; hint: string; color: string }> = {
    0: { label: 'Empty',   hint: 'Needs gentleness and less load.',       color: '#9F1239' },
    1: { label: 'Low',     hint: 'Protect attention and keep asks small.', color: '#DC2626' },
    2: { label: 'Fragile', hint: 'Momentum is possible, but lightly.',    color: '#D97706' },
    3: { label: 'Steady',  hint: 'Good for normal work and routine.',     color: '#6B7280' },
    4: { label: 'Clear',   hint: 'Good window for deeper focus.',         color: '#0F766E' },
    5: { label: 'Bright',  hint: 'Use it for bold or complex work.',      color: '#16A34A' },
  };
  return meta[score];
}

export function getEnergyMeta(energy: number) {
  const meta: Record<number, { label: string; hint: string }> = {
    0: { label: 'Flat',       hint: 'Very low activation. Rest if possible.' },
    1: { label: 'Low',        hint: 'Slow start. Routine tasks only.' },
    2: { label: 'Moderate',   hint: 'Enough to get going.' },
    3: { label: 'Steady',     hint: 'Normal activation level.' },
    4: { label: 'High',       hint: 'Good for complex or creative work.' },
    5: { label: 'Wired',      hint: 'High arousal. Channel it carefully.' },
  };
  return meta[energy] ?? meta[3];
}

export function formatMoodTime(entry: MoodEntry) {
  if (entry.mode === 'range' && entry.rangeStart && entry.rangeEnd) {
    const fmt = (iso: string) =>
      new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${fmt(entry.rangeStart)}-${fmt(entry.rangeEnd)}`;
  }
  return formatLoggedMoment(entry.capturedAt);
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
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function getAverageMood(entries: MoodEntry[]) {
  const scored = entries.filter(e => e.score !== null);
  if (scored.length === 0) return 0;
  return scored.reduce((sum, e) => sum + (e.score ?? 0), 0) / scored.length;
}

export function getDefaultPeriodLabel(date = new Date()) {
  const hour = date.getHours();
  if (hour < 8)  return 'Early morning';
  if (hour < 12) return 'Morning';
  if (hour < 15) return 'Midday';
  if (hour < 18) return 'Afternoon';
  if (hour < 21) return 'Evening';
  return 'Late night';
}

// ─── Query keys ───────────────────────────────────────────────────────────────

export const moodKeys = {
  all:        ['moods'] as const,
  list:       () => [...moodKeys.all, 'list'] as const,
  timeline:   (days: number) => [...moodKeys.all, 'timeline', days] as const,
  aggregates: (days: number) => [...moodKeys.all, 'aggregates', days] as const,
};

// ─── React Query hooks ────────────────────────────────────────────────────────

export function useMoods() {
  return useQuery({
    queryKey: moodKeys.list(),
    queryFn:  listMoods,
  });
}

export function useMoodTimeline(days = 7) {
  return useQuery({
    queryKey: moodKeys.timeline(days),
    queryFn:  () => getMoodTimeline(days),
  });
}

export function useMoodAggregates(days = 7) {
  return useQuery<MoodAggregates>({
    queryKey: moodKeys.aggregates(days),
    queryFn:  () => getMoodAggregates(days),
  });
}

export function useCreateMood() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateMoodPayload) => createMood(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: moodKeys.all });
    },
  });
}

// ─── Hour-to-ISO helper (for range mode) ─────────────────────────────────────

export function hourToIso(timeStr: string, date = new Date()): string {
  const [h, m] = timeStr.split(':').map(Number);
  const d = new Date(date);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

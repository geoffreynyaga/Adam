import type { MoodEntry, MoodLabel, MoodScore } from '@/types';
import { get, post } from './utils';

// Snake_case shape returned by Django
interface ApiMoodEntry {
  id: number;
  score: number | null;
  energy: number | null;
  labels: string[];
  note: string;
  captured_at: string;
  mode: string;
  range_start: string | null;
  range_end: string | null;
  role: string;
  source_kind: string;
  focus_session: number | null;
  transaction: number | null;
  meeting: number | null;
  task: number | null;
}

function adaptMoodEntry(api: ApiMoodEntry): MoodEntry {
  return {
    id: api.id,
    score: api.score as MoodScore | null,
    energy: api.energy,
    labels: api.labels as MoodLabel[],
    note: api.note || undefined,
    capturedAt: api.captured_at,
    mode: api.mode === 'point' ? 'now' : 'range',
    rangeStart: api.range_start ?? undefined,
    rangeEnd: api.range_end ?? undefined,
    role: api.role,
    sourceKind: api.source_kind,
    focusSession: api.focus_session,
    transaction: api.transaction,
    meeting: api.meeting,
    task: api.task,
  };
}

export interface CreateMoodPayload {
  score?: number | null;
  energy?: number | null;
  labels?: MoodLabel[];
  note?: string;
  mode?: 'point' | 'range';
  range_start?: string | null;
  range_end?: string | null;
  role?: string;
  source_kind?: string;
  focus_session?: number | null;
  transaction?: number | null;
  meeting?: number | null;
  task?: number | null;
  captured_at?: string;
}

export interface MoodAggregates {
  daily_mood: Array<{ date: string; avg_score: number | null; count: number }>;
  daily_energy: Array<{ date: string; avg_energy: number | null; count: number }>;
  by_source: Array<{ source: string; avg_score: number | null; count: number }>;
  top_labels: Array<{ label: string; count: number }>;
}

export function createMood(payload: CreateMoodPayload): Promise<MoodEntry> {
  return post('/api/mood/', payload).then(adaptMoodEntry);
}

export function listMoods(): Promise<MoodEntry[]> {
  return get('/api/mood/').then((data: ApiMoodEntry[]) => data.map(adaptMoodEntry));
}

export function getMoodTimeline(days = 7): Promise<MoodEntry[]> {
  return get(`/api/mood/timeline/?days=${days}`).then((data: ApiMoodEntry[]) => data.map(adaptMoodEntry));
}

export function getMoodAggregates(days = 7): Promise<MoodAggregates> {
  return get(`/api/mood/aggregates/?days=${days}`);
}

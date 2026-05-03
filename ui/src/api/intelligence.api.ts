import { get } from './utils';

export interface DailyBriefing {
  id?: number;
  summary: string;
  status: 'normal' | 'heavy' | 'critical';
  report_date: string;
  created_at: string;
  mood_summary?: string;
}

interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export async function getTodayBriefing(): Promise<DailyBriefing | null> {
  try {
    const data = await get('/api/intelligence/briefing/today/');
    if (!data) return null;
    return data as DailyBriefing;
  } catch {
    return null;
  }
}

export async function getLatestBriefing(): Promise<DailyBriefing | null> {
  try {
    const data = await get('/api/intelligence/briefings/latest/');
    if (!data) return null;
    return data as DailyBriefing;
  } catch {
    return null;
  }
}

export async function getBriefings(page = 1, pageSize = 14): Promise<Paginated<DailyBriefing>> {
  return get(`/api/intelligence/briefings/?page=${page}&page_size=${pageSize}`);
}

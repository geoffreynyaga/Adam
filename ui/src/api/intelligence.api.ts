import { get } from './utils';

export interface DailyBriefing {
  summary: string;
  status: 'normal' | 'heavy' | 'critical';
  report_date: string;
  created_at: string;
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

import type { JobContextSetting } from '@/types';
import { get } from './utils';

interface ApiJobContextSetting {
  key: string;
  label: string;
  color_hex: string;
}

export async function getJobContexts(): Promise<JobContextSetting[]> {
  const data: ApiJobContextSetting[] = await get('/api/core/job-contexts/');
  return data.map(ctx => ({
    key: ctx.key as JobContextSetting['key'],
    label: ctx.label,
    colorHex: ctx.color_hex,
  }));
}

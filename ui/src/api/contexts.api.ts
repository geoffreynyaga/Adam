import type { JobContextSetting } from '@/types';
import { get } from './utils';

interface ApiJobContextSetting {
  id: number;
  name: string;
  slug: string;
  color_hex: string;
}

export async function getJobContexts(): Promise<JobContextSetting[]> {
  const data: ApiJobContextSetting[] = await get('/api/core/job-contexts/');
  return data.map(ctx => ({
    id: ctx.id,
    name: ctx.name,
    slug: ctx.slug,
    colorHex: ctx.color_hex,
  }));
}

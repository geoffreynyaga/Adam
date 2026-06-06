import type { JobContextSetting } from '@/types';
import { get, patch } from './utils';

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

export interface CoreSettings {
  default_job_context_id: number | null;
  default_job_context_slug: string | null;
  default_job_context_name: string | null;
}

export async function getCoreSettings(): Promise<CoreSettings> {
  return get('/api/core/settings/');
}

export async function updateCoreSettings(payload: {
  default_job_context?: number | null;
}): Promise<CoreSettings> {
  return patch('/api/core/settings/', payload);
}

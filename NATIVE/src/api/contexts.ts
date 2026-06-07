import { get, saveToSecureStore } from './utils';

export interface JobContext {
  id: number;
  name: string;
  slug: string;
  colorHex: string;
}

export const GetJobContextsAPI = async (): Promise<JobContext[]> => {
  const data = await get<{ id: number; name: string; slug: string; color_hex: string }[]>(
    '/api/core/job-contexts/'
  );
  return data.map((ctx) => ({
    id: ctx.id,
    name: ctx.name,
    slug: ctx.slug,
    colorHex: ctx.color_hex,
  }));
};

export interface CoreSettings {
  default_job_context_id: number | null;
  default_job_context_slug: string | null;
  default_job_context_name: string | null;
}

export const GetCoreSettingsAPI = async (): Promise<CoreSettings> =>
  get<CoreSettings>('/api/core/settings/');

export const CacheVoiceContextAPI = async (): Promise<void> => {
  const [settings, contexts] = await Promise.all([
    GetCoreSettingsAPI(),
    GetJobContextsAPI(),
  ]);

  if (settings.default_job_context_slug) {
    await saveToSecureStore('defaultJobContextSlug', settings.default_job_context_slug);
  }
  await saveToSecureStore(
    'jobContextOptions',
    JSON.stringify(contexts.map((ctx) => ctx.slug))
  );
};

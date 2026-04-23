import { get } from './utils';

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

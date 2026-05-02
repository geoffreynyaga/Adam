import type { JobContext, JobContextSetting } from '@/types';

export interface MentionOption {
  id: string;
  name: string;
  handle: string;
  initials: string;
  org: string;
  jobContext: JobContext;
  color: string;
}

export interface CommandOption {
  slug: string;
  label: string;
  color: string;
  contextSlug?: string | null;
}

export interface TriggerMatch {
  type: 'mention' | 'command';
  query: string;
  start: number;
}

export function detectTrigger(text: string, cursorPos: number): TriggerMatch | null {
  const before = text.slice(0, cursorPos);

  const mentionMatch = before.match(/@(\w*)$/);
  if (mentionMatch) {
    return { type: 'mention', query: mentionMatch[1], start: before.lastIndexOf('@') };
  }

  const commandMatch = before.match(/\/(\w*)$/);
  if (commandMatch) {
    return { type: 'command', query: commandMatch[1], start: before.lastIndexOf('/') };
  }

  return null;
}

export function extractMentionHandles(text: string): string[] {
  const handles: string[] = [];
  const regex = /@(\w+)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const handle = `@${m[1]}`;
    if (!handles.includes(handle)) handles.push(handle);
  }
  return handles;
}

export function buildContextColorMap(jobContexts: JobContextSetting[]): Record<string, string> {
  return jobContexts.reduce(
    (acc, ctx) => { acc[ctx.slug] = ctx.colorHex; return acc; },
    {} as Record<string, string>
  );
}

export function buildMentionOptions(apiPeople: any[], contextColorMap: Record<string, string>): MentionOption[] {
  return apiPeople.map(c => ({
    id: String(c.id),
    name: c.full_name ?? c.name ?? '',
    handle: String(c.handle ?? '').trim(),
    initials: (c.full_name ?? c.name ?? '?').split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase(),
    org: c.organisation?.name ?? '',
    jobContext: (c.context?.slug ?? '') as JobContext,
    color: contextColorMap[c.context?.slug ?? ''] ?? '#64748B',
  })).filter(c => c.handle.length > 0);
}

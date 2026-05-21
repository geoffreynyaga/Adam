/**
 * taskThemes.ts -- Theme labels, shirt sizes, and comment copy banks.
 *
 * Day-1 theme: Academic Chaos. See /levels.md "Decisions Locked" for the
 * full plan. Priority is the sole source of truth for the tier; this module
 * derives label, icon key, and comment from the priority integer.
 *
 * Shirt size is derived from estimated_minutes using front-loaded bins
 * (XS 1-10, S 11-25, M 26-45, L 46-75, XL 76-120). No XXL: no task should
 * exceed 120 minutes -- split it before saving.
 *
 * Comments only render when shouldShowComment returns true (overdue or
 * due today). All other surfaces show the 2-line card.
 */

import type { Task } from '@/types';

export type TaskThemeKey = 'academic_chaos';

export const DEFAULT_THEME: TaskThemeKey = 'academic_chaos';

export type Priority = 1 | 2 | 3 | 4 | 5;
export type ShirtSize = 'XS' | 'S' | 'M' | 'L' | 'XL';

export interface ThemeTier {
  label: string;
  shortLabel: string;
  iconKey: string;
  comments: readonly string[];
}

export const TASK_THEMES: Record<TaskThemeKey, Record<Priority, ThemeTier>> = {
  academic_chaos: {
    1: {
      label: 'Einstein Problem',
      shortLabel: 'Einstein',
      iconKey: 'einstein_tongue',
      comments: [
        'Tiny task, Nobel-sized consequences.',
        'This one is wearing a fake mustache and calling itself "later".',
        'Five minutes here may prevent a full timeline collapse.',
        'The math is ugly, but the first move is probably small.',
        'Do this before the universe starts asking follow-up questions.',
      ],
    },
    2: {
      label: 'Professor Problem',
      shortLabel: 'Professor',
      iconKey: 'professor_glasses',
      comments: [
        'Office hours are now. Bring the document.',
        'Serious face, glasses on, nonsense reduced by 40 percent.',
        'This task has tenure. It is not leaving by itself.',
        'Approach calmly. It can smell panic.',
        'Give it one clean pass before it starts assigning homework.',
      ],
    },
    3: {
      label: 'Grad Student Problem',
      shortLabel: 'Grad Student',
      iconKey: 'graduate_cap',
      comments: [
        'Annoying, caffeinated, survivable.',
        'This is not impossible. It is just wearing a deadline costume.',
        'Start messy. Refine after coffee.',
        'The first draft is allowed to be emotionally questionable.',
        'Do the ugly version, then become brilliant in revision.',
      ],
    },
    4: {
      label: 'Undergraduate Problem',
      shortLabel: 'Undergrad',
      iconKey: 'teen_student',
      comments: [
        'Mild chaos, manageable consequences.',
        'Open the file. Pretend this counts as maturity.',
        'This task needs a hoodie, a browser tab, and basic momentum.',
        'Low drama. Still real. Go poke it.',
        'Future you asked politely. Suspicious, but fair.',
      ],
    },
    5: {
      label: 'Kindergarten Worksheet',
      shortLabel: 'Kindergarten',
      iconKey: 'toddler_scholar',
      comments: [
        'Just do the little thing.',
        'XS difficulty. Adult-level avoidance.',
        'Two clicks and a tiny sigh.',
        'This does not need a strategy deck.',
        'Put the pencil on the paper.',
      ],
    },
  },
};

/** Lookup the tier definition for a priority + theme. */
export function getThemeTier(priority: Priority, theme: TaskThemeKey = DEFAULT_THEME): ThemeTier {
  return TASK_THEMES[theme][priority];
}

/**
 * Derive shirt size from estimated minutes. Returns null when minutes is 0
 * (the default for unsized tasks) so the chip can be hidden.
 */
export function getShirtSize(estimatedMinutes: number): ShirtSize | null {
  if (!estimatedMinutes || estimatedMinutes <= 0) return null;
  if (estimatedMinutes <= 10) return 'XS';
  if (estimatedMinutes <= 25) return 'S';
  if (estimatedMinutes <= 45) return 'M';
  if (estimatedMinutes <= 75) return 'L';
  return 'XL';
}

/**
 * Decide whether to render the comment line under the label. Only fires for
 * tasks that are overdue or due today; everywhere else we keep the 2-line card.
 */
export function shouldShowComment(task: Pick<Task, 'deadline' | 'status'>): boolean {
  if (!task.deadline) return false;
  if (task.status === 'completed') return false;
  const now = new Date();
  const due = new Date(task.deadline);
  if (due < now) return true; // overdue
  // Due today (local): same calendar date
  return (
    due.getFullYear() === now.getFullYear()
    && due.getMonth() === now.getMonth()
    && due.getDate() === now.getDate()
  );
}

/**
 * Pick a deterministic comment from the tier's copy bank. Uses the task id
 * as a seed so the same task always shows the same line within a session,
 * and the bank rotates as you scan a list of tasks.
 */
export function getComment(
  task: Pick<Task, 'id' | 'priority'>,
  theme: TaskThemeKey = DEFAULT_THEME,
): string {
  const tier = getThemeTier(task.priority as Priority, theme);
  const idx = hashStringToIndex(task.id, tier.comments.length);
  return tier.comments[idx];
}

function hashStringToIndex(id: string, len: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % len;
}

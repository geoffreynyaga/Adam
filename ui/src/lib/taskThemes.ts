/**
 * taskThemes.ts -- Theme labels and shirt sizes for the Academic Chaos priority system.
 *
 * Priority is the sole source of truth for the tier. Nudge copy (per-task AI
 * comments) is stored on Task.nudge (fetched from the backend) and rendered
 * only when shouldShowComment returns true.
 */

import { Atom, Baby, Backpack, Glasses, GraduationCap, type LucideIcon } from 'lucide-react';

import type { Task } from '@/types';

export type TaskThemeKey = 'academic_chaos';

export const DEFAULT_THEME: TaskThemeKey = 'academic_chaos';

export type Priority = 1 | 2 | 3 | 4 | 5;
export type ShirtSize = 'XS' | 'S' | 'M' | 'L' | 'XL';

export interface ThemeTier {
  label: string;
  shortLabel: string;
  iconKey: string;
  Icon: LucideIcon;
}

export const TASK_THEMES: Record<TaskThemeKey, Record<Priority, ThemeTier>> = {
  academic_chaos: {
    1: {
      label: 'Einstein Problem',
      shortLabel: 'Einstein',
      iconKey: 'einstein_tongue',
      Icon: Atom,
    },
    2: {
      label: 'Professor Problem',
      shortLabel: 'Professor',
      iconKey: 'professor_glasses',
      Icon: Glasses,
    },
    3: {
      label: 'Grad Student Problem',
      shortLabel: 'Grad Student',
      iconKey: 'graduate_cap',
      Icon: GraduationCap,
    },
    4: {
      label: 'Undergraduate Problem',
      shortLabel: 'Undergrad',
      iconKey: 'teen_student',
      Icon: Backpack,
    },
    5: {
      label: 'Kindergarten Worksheet',
      shortLabel: 'Kindergarten',
      iconKey: 'toddler_scholar',
      Icon: Baby,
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
 * Decide whether to render the nudge line under the label. Only fires for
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
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate()
  );
}

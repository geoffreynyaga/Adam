import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { UrgencyLevel } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function daysFromNow(iso: string): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(iso);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

/** Human-readable relative time, hour-precise when within 24h */
export function naturalDate(iso: string): string {
  const now = new Date();
  const target = new Date(iso);
  const diffMs = target.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));
  const diffDays = daysFromNow(iso);

  if (diffDays < -7) return `${Math.abs(diffDays)}d overdue`;
  if (diffDays < -1) return `${Math.abs(diffDays)} days overdue`;
  if (diffDays < 0) return 'yesterday — overdue';
  if (diffHours <= 0) return 'overdue now';
  if (diffHours < 1) return 'due in minutes';
  if (diffHours < 4) return `in ${diffHours}h`;
  if (diffHours < 24) return `today · ${diffHours}h left`;
  if (diffDays === 1) return 'tomorrow';
  if (diffDays < 7) return `in ${diffDays} days`;
  if (diffDays < 14) return 'next week';
  return formatDate(iso);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function jobContextLabel(ctx: string): string {
  const map: Record<string, string> = {
    canonical: 'Job A',
    precision_drones: 'Job B',
    personal: 'Personal',
  };
  return map[ctx] ?? ctx;
}

export function getUrgencyLevel(deadline?: string): UrgencyLevel {
  if (!deadline) return 'normal';
  const days = daysFromNow(deadline);
  if (days < -3) return 'critical';
  if (days < 0) return 'overdue';
  if (days === 0) return 'due-today';
  if (days <= 2) return 'urgent';
  if (days <= 5) return 'soon';
  return 'normal';
}

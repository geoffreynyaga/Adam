import * as Calendar from 'expo-calendar';

import { Colors } from '@/constants/theme';

import type { DeviceEvent } from './types';

export const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Returns the day grid used by the mini month calendar, including leading blanks.
 */
export function getDates(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dates: Date[] = [];

  for (let i = 0; i < firstDay; i += 1) dates.push(new Date(0));
  for (let day = 1; day <= daysInMonth; day += 1) dates.push(new Date(year, month, day));

  return dates;
}

/**
 * Formats a date as `YYYY-MM-DD` for calendar grouping and selection.
 */
export function dateStr(date: Date): string {
  if (!date.getFullYear()) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/**
 * Formats a timestamp for compact display in the calendar UI.
 */
export function formatTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Infers a display type from the native event payload.
 */
export function eventTypeFor(
  event: Calendar.Event,
  attendeeCount: number
): DeviceEvent['type'] {
  if (event.allDay) return 'deadline';
  if (attendeeCount > 0) return 'meeting';

  const searchableText = `${event.title ?? ''} ${event.location ?? ''} ${event.notes ?? ''}`.toLowerCase();
  if (
    searchableText.includes('meet.google.com') ||
    searchableText.includes('zoom') ||
    searchableText.includes('teams')
  ) {
    return 'meeting';
  }

  return 'personal';
}

/**
 * Normalizes Expo calendar color values into a hex string.
 */
export function calendarColor(raw: string | undefined | null): string {
  if (!raw) return Colors.accent;
  if (raw.startsWith('#')) return raw;
  return `#${raw}`;
}

/**
 * Extracts the best-available meeting URL from a native event payload.
 */
export function extractMeetingUrl(event: Calendar.Event): string {
  if (event.url) return event.url;
  const text = `${event.notes ?? ''}`;
  const match = text.match(/https:\/\/[^\s]+/);
  return match?.[0] ?? '';
}

/**
 * Extracts the organizer email from the native event payload.
 */
export function extractOrganizerEmail(event: Calendar.Event): string {
  if (event.organizer?.url?.startsWith('mailto:')) {
    return event.organizer.url.replace('mailto:', '');
  }
  return event.organizerEmail ?? '';
}

/**
 * Builds the week strip dates anchored on the currently selected day.
 */
export function buildWeekDates(selectedDate: string): string[] {
  const selectedDateObj = new Date(`${selectedDate}T00:00:00`);
  const weekStart = new Date(selectedDateObj);
  weekStart.setDate(selectedDateObj.getDate() - selectedDateObj.getDay());

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return dateStr(date);
  });
}

/**
 * Returns the visible time labels used by the day timeline.
 */
export function buildTimelineHours(): number[] {
  return Array.from({ length: 13 }, (_, index) => index + 8);
}

/**
 * Returns the default sync window for the active workweek.
 * On weekdays, this is today through Friday.
 * On weekends, this rolls forward to next Monday through Friday.
 */
export function buildDefaultWorkweekRange(anchorDate: Date): {
  rangeStart: Date;
  rangeEnd: Date;
} {
  const rangeStart = new Date(anchorDate);
  rangeStart.setHours(0, 0, 0, 0);
  const dayOfWeek = rangeStart.getDay();

  if (dayOfWeek === 6) {
    rangeStart.setDate(rangeStart.getDate() + 2);
  } else if (dayOfWeek === 0) {
    rangeStart.setDate(rangeStart.getDate() + 1);
  }

  const rangeEnd = new Date(rangeStart);
  const normalizedDayOfWeek = rangeStart.getDay();
  const daysUntilFriday = normalizedDayOfWeek >= 1 && normalizedDayOfWeek <= 5
    ? 5 - normalizedDayOfWeek
    : 0;
  rangeEnd.setDate(rangeEnd.getDate() + daysUntilFriday);
  rangeEnd.setHours(23, 59, 59, 999);

  return { rangeStart, rangeEnd };
}

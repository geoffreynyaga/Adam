// Preset defer dates rendered as quick chips. All anchor at 09:00 local time
// because the user picks "Tuesday" meaning "first thing Tuesday", not midnight.

export interface DeferPreset {
  label: string;
  iso: string;
}

function atNineAm(d: Date): Date {
  d.setHours(9, 0, 0, 0);
  return d;
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

// Next occurrence of weekday (0 = Sunday, 1 = Monday, ..., 5 = Friday).
// If today is already that weekday, return one week from today, never today.
function nextWeekday(base: Date, weekday: number): Date {
  const todays = base.getDay();
  let diff = weekday - todays;
  if (diff <= 0) diff += 7;
  return addDays(base, diff);
}

export function getDeferPresets(now: Date = new Date()): DeferPreset[] {
  return [
    { label: 'Tomorrow', iso: atNineAm(addDays(now, 1)).toISOString() },
    { label: 'This Friday', iso: atNineAm(nextWeekday(now, 5)).toISOString() },
    { label: 'Next Monday', iso: atNineAm(nextWeekday(now, 1)).toISOString() },
  ];
}

// Convert a date input value (yyyy-mm-dd) to ISO at 09:00 local.
export function pickedDateToIso(value: string): string {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  const t = new Date(y, m - 1, d, 9, 0, 0, 0);
  return t.toISOString();
}

// Tomorrow as yyyy-mm-dd in local time, used as `min` on the date input
// because deferring to today contradicts the snooze-vs-defer split.
export function tomorrowInputValue(now: Date = new Date()): string {
  const t = addDays(now, 1);
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, '0');
  const d = String(t.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

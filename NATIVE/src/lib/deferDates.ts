// Mirror of ui/src/lib/deferDates.ts. Kept duplicate (not shared) because the
// frontends ship separately and pulling in a shared package for three functions
// would be more friction than the duplication.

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

// Native picker hands back a full Date. Anchor to 09:00 local for consistency
// with the chip presets so the user sees the same effective time regardless of
// which path they used.
export function pickedDateToIso(picked: Date): string {
  const d = new Date(picked);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

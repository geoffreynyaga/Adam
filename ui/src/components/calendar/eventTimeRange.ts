import { format } from 'date-fns';

interface EventTimeRange {
  startFmt: string;
  endFmt: string;
  durationLabel: string;
}

export function getEventTimeRange(startsAt?: string | null, endsAt?: string | null): EventTimeRange {
  const startDate = startsAt ? new Date(startsAt) : null;
  const endDate = endsAt ? new Date(endsAt) : null;
  const startFmt = startDate && !isNaN(startDate.getTime()) ? format(startDate, 'EEE d MMM, HH:mm') : '';
  const endFmt = endDate && !isNaN(endDate.getTime()) ? format(endDate, 'HH:mm') : '';
  const durationMs = startDate && endDate ? endDate.getTime() - startDate.getTime() : 0;
  const durationMin = Math.round(durationMs / 60000);
  const durationLabel = durationMin < 60
    ? `${durationMin}m`
    : `${Math.floor(durationMin / 60)}h${durationMin % 60 ? ` ${durationMin % 60}m` : ''}`;

  return { startFmt, endFmt, durationLabel };
}

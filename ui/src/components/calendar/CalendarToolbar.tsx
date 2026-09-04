import { format } from 'date-fns';

import type { CalendarView } from './CalendarGrid';

interface CalendarToolbarProps {
  label: string;
  date: Date;
  view: CalendarView;
  views: CalendarView[];
  onNavigate: (action: 'TODAY' | 'PREV' | 'NEXT') => void;
  onView: (view: CalendarView) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function CalendarToolbar({ label, date, view, views, onNavigate, onView }: CalendarToolbarProps) {
  const isDay = view === 'day';
  const dayLabel = isDay ? format(date, 'EEE d MMM') : format(date, 'MMM yyyy');

  return (
    <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Navigation */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          onClick={() => onNavigate('TODAY')}
          className="hidden items-center rounded-full border border-ink/10 bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 shadow-sm backdrop-blur transition-colors hover:bg-surface-2 sm:flex"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
        >
          Today
        </button>

        <button
          onClick={() => onNavigate('PREV')}
          className="rounded-lg px-2.5 py-1.5 text-ink-2 transition-colors hover:bg-surface"
          aria-label="Previous"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        {/* Mobile: tappable date goes to today */}
        <button
          onClick={() => onNavigate('TODAY')}
          className="px-1 text-base font-medium text-ink sm:hidden"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          aria-label="Go to today"
        >
          {dayLabel}
        </button>

        {/* Desktop: plain label */}
        <span
          className="hidden select-none px-1 text-lg font-normal text-ink sm:block"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
        >
          {label}
        </span>

        <button
          onClick={() => onNavigate('NEXT')}
          className="rounded-lg px-2.5 py-1.5 text-ink-2 transition-colors hover:bg-surface"
          aria-label="Next"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* View switcher */}
      {views.length > 1 && (
        <div className="flex w-fit flex-shrink-0 items-center gap-1 rounded-xl border border-ink/10 bg-surface p-1 shadow-sm backdrop-blur">
          {views.map(v => (
            <button
              key={v}
              onClick={() => onView(v)}
              className={[
                'rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                v === view
                  ? 'bg-ink text-cream shadow-sm'
                  : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
              ].join(' ')}
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
            >
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

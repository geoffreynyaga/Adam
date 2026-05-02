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
    <div className="flex items-center justify-between gap-2 px-1 py-2 border-b border-stone-100 bg-white">
      {/* Navigation */}
      <div className="flex items-center gap-1 min-w-0">
        <button
          onClick={() => onNavigate('TODAY')}
          className="hidden sm:flex items-center px-2.5 py-1 rounded text-xs font-medium text-stone-500 border border-stone-200 hover:bg-stone-50 transition-colors"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          Today
        </button>

        <button
          onClick={() => onNavigate('PREV')}
          className="p-1.5 rounded text-stone-500 hover:bg-stone-100 transition-colors"
          aria-label="Previous"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        {/* Mobile: tappable date goes to today */}
        <button
          onClick={() => onNavigate('TODAY')}
          className="text-sm font-semibold text-stone-800 px-1 sm:hidden"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
          aria-label="Go to today"
        >
          {dayLabel}
        </button>

        {/* Desktop: plain label */}
        <span
          className="hidden sm:block text-sm font-semibold text-stone-800 px-1 select-none"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {label}
        </span>

        <button
          onClick={() => onNavigate('NEXT')}
          className="p-1.5 rounded text-stone-500 hover:bg-stone-100 transition-colors"
          aria-label="Next"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* View switcher */}
      {views.length > 1 && (
        <div className="flex items-center gap-0.5 bg-stone-100 rounded-md p-0.5 flex-shrink-0">
          {views.map(v => (
            <button
              key={v}
              onClick={() => onView(v)}
              className={[
                'px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors',
                v === view
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-500 hover:text-stone-700',
              ].join(' ')}
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

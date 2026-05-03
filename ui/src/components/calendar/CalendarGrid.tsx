import React, { useEffect, useMemo, useRef } from 'react';
import { addDays, differenceInMinutes, format, isSameDay, startOfDay, startOfWeek } from 'date-fns';

import type { Meeting, StagedCalendarEvent } from '@/api/calendar.api';

export type CalendarView = 'day' | 'week';
export type CalendarEventKind = 'confirmed' | 'staged';

export interface CalendarGridEvent {
  id: number;
  title: string;
  start: Date;
  end: Date;
  kind: CalendarEventKind;
  resource: Meeting | StagedCalendarEvent;
}

export interface CalendarEventStyle {
  backgroundColor: string;
  border: string;
  borderRadius: string;
  color: string;
  opacity: number;
}

interface CalendarGridProps {
  date: Date;
  events: CalendarGridEvent[];
  eventStyleGetter: (event: CalendarGridEvent) => { style: CalendarEventStyle };
  onSelectEvent: (event: CalendarGridEvent) => void;
  scrollToTime: Date;
  view: CalendarView;
}

const HOUR_HEIGHT = 56;
const DAY_MINUTES = 24 * 60;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function getDays(date: Date, view: CalendarView) {
  if (view === 'day') return [startOfDay(date)];
  const weekStart = startOfWeek(date);
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

function clampEventToDay(event: CalendarGridEvent, day: Date) {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);

  if (event.start >= dayEnd || event.end <= dayStart) return null;

  const visibleStart = event.start > dayStart ? event.start : dayStart;
  const visibleEnd = event.end < dayEnd ? event.end : dayEnd;
  const startsBeforeDay = event.start < dayStart;
  const endsAfterDay = event.end > dayEnd;
  const top = Math.max(0, differenceInMinutes(visibleStart, dayStart));
  const duration = Math.max(20, differenceInMinutes(visibleEnd, visibleStart));

  return { duration, endsAfterDay, startsBeforeDay, top };
}

export function CalendarGrid({ date, events, eventStyleGetter, onSelectEvent, scrollToTime, view }: CalendarGridProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const days = useMemo(() => getDays(date, view), [date, view]);
  const timelineHeight = 24 * HOUR_HEIGHT;

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    const minutes = scrollToTime.getHours() * 60 + scrollToTime.getMinutes();
    scroller.scrollTop = Math.max(0, (minutes / 60) * HOUR_HEIGHT - 32);
  }, [scrollToTime]);

  return (
    <div className="card-frost overflow-hidden rounded-b-xl border-t-0" data-testid="calendar-grid" style={{ borderRadius: '0 0 18px 18px' }}>
      <div className="grid border-b border-ink/10 bg-white/30" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-r border-ink/10" />
        {days.map(day => (
          <div
            key={day.toISOString()}
            className={["px-2 py-2 text-center border-r border-ink/10 last:border-r-0", isSameDay(day, new Date()) ? 'bg-peach/40' : ''].join(' ')}
          >
            <div className="text-[0.62rem] uppercase tracking-[0.16em] text-mute" style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}>{format(day, 'EEE')}</div>
            <div className="mt-0.5 text-sm font-semibold text-ink">{format(day, 'd MMM')}</div>
          </div>
        ))}
      </div>

      <div ref={scrollRef} className="max-h-[calc(100vh-15rem)] min-h-[28rem] overflow-y-auto" data-testid="calendar-scroll-area">
        <div className="grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))`, height: timelineHeight }}>
          <div className="relative border-r border-ink/10 bg-white/20">
            {HOURS.map(hour => (
              <div
                key={hour}
                className="absolute right-1 pr-1 text-[0.65rem] font-normal tracking-[0.02em] text-mute"
                style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace', top: hour * HOUR_HEIGHT - 7 }}
              >
                {format(new Date(2020, 0, 1, hour), 'HH:mm')}
              </div>
            ))}
          </div>

          {days.map(day => (
            <div key={day.toISOString()} className="relative border-r border-ink/10 last:border-r-0">
              {HOURS.map(hour => (
                <div key={hour} className="absolute inset-x-0 border-t border-ink/10/80" style={{ top: hour * HOUR_HEIGHT }} />
              ))}

              {events.map(event => {
                const placement = clampEventToDay(event, day);
                if (!placement) return null;

                const { style } = eventStyleGetter(event);
                const top = (placement.top / 60) * HOUR_HEIGHT;
                const height = (placement.duration / 60) * HOUR_HEIGHT;
                const title = [placement.startsBeforeDay ? 'Continues: ' : '', event.title, placement.endsAfterDay ? ' continues' : ''].join('');

                return (
                  <button
                    key={`${event.kind}-${event.id}-${day.toISOString()}`}
                    type="button"
                    className="absolute left-1 right-1 overflow-hidden px-2 py-1 text-left text-[0.72rem] leading-tight shadow-sm transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-stone-400"
                    data-testid="calendar-event"
                    onClick={() => onSelectEvent(event)}
                    style={{
                      backgroundColor: style.backgroundColor,
                      border: style.border,
                      borderRadius: style.borderRadius,
                      color: style.color,
                      height: Math.max(20, height),
                      opacity: style.opacity,
                      top,
                    }}
                    title={title}
                  >
                    <span className="block truncate font-semibold">{title}</span>
                    <span className="block truncate opacity-80">
                      {format(event.start, 'HH:mm')} - {format(event.end, 'HH:mm')}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

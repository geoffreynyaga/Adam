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

const HOUR_HEIGHT = 48;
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
  const gridTemplateColumns = `60px repeat(${days.length}, minmax(${view === 'week' ? '132px' : '0'}, 1fr))`;
  const minGridWidth = view === 'week' ? 980 : undefined;

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    const minutes = scrollToTime.getHours() * 60 + scrollToTime.getMinutes();
    scroller.scrollTop = Math.max(0, (minutes / 60) * HOUR_HEIGHT - 32);
  }, [scrollToTime]);

  return (
    <div className="card-frost overflow-hidden" data-testid="calendar-grid">
      <div className="overflow-x-auto">
        <div style={{ minWidth: minGridWidth }}>
          <div className="grid border-b border-ink/10 bg-surface" style={{ gridTemplateColumns }}>
            <div className="border-r border-ink/10" />
            {days.map(day => (
              <div
                key={day.toISOString()}
                className={["border-r border-ink/10 px-2 py-3 text-center last:border-r-0", isSameDay(day, new Date()) ? 'bg-peach/45' : ''].join(' ')}
              >
                <div className="text-[0.64rem] font-medium uppercase tracking-[0.16em] text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>{format(day, 'EEE')}</div>
                <div className={["mt-1 text-base font-medium", isSameDay(day, new Date()) ? 'text-primary' : 'text-ink'].join(' ')} style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                  {format(day, 'd MMM')}
                </div>
              </div>
            ))}
          </div>

          <div ref={scrollRef} className="max-h-[calc(100vh-17rem)] min-h-[28rem] overflow-y-auto" data-testid="calendar-scroll-area">
            <div className="grid" style={{ gridTemplateColumns, height: timelineHeight }}>
              <div className="relative border-r border-ink/10 bg-surface">
                {HOURS.map(hour => (
                  <div
                    key={hour}
                    className="absolute right-1 px-1 pt-0.5 text-right text-[0.62rem] font-normal tracking-[0.06em] text-mute"
                    style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace', top: hour * HOUR_HEIGHT }}
                  >
                    {format(new Date(2020, 0, 1, hour), 'HH:mm')}
                  </div>
                ))}
              </div>

              {days.map(day => (
                <div key={day.toISOString()} className="relative border-r border-ink/10 last:border-r-0">
                  {HOURS.map(hour => (
                    <div key={hour} className="absolute inset-x-0 border-t border-ink/10" style={{ top: hour * HOUR_HEIGHT }} />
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
                        className="absolute left-1 right-1 overflow-hidden px-2.5 py-1.5 text-left text-[0.72rem] leading-tight shadow-sm transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-primary"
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
                        <span className="block truncate font-medium" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>{title}</span>
                        <span className="mt-0.5 block truncate opacity-80" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace', fontSize: '10px' }}>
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
      </div>
    </div>
  );
}

import 'react-big-calendar/lib/css/react-big-calendar.css';

import { Calendar as BigCalendar, dateFnsLocalizer, View } from 'react-big-calendar';
import { format, getDay, parse, startOfWeek } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { IcsUploadPanel } from '@/components/calendar/IcsUploadPanel';
import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { CalendarEvent, CalendarFeed, getEventDetail, getEvents, getFeeds } from '@/api/calendar.api';
import { cn } from '@/lib/utils';

// ─── Localizer ────────────────────────────────────────────────────────────────

const locales = { 'en-US': enUS };

const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

// ─── Event color resolution ───────────────────────────────────────────────────
// Priority: feed.color → job_context.color_hex → stone fallback

const DEFAULT_EVENT_COLOR = '#78716c';

function hexToEventStyle(hex: string) {
  return { bg: hex || DEFAULT_EVENT_COLOR, text: '#fff' };
}

function resolveEventColor(ev: CalendarEvent, feedMap: Map<number, CalendarFeed>) {
  const feed = feedMap.get(ev.feed);
  if (feed?.color) return hexToEventStyle(feed.color);
  if (ev.job_context?.color_hex) return hexToEventStyle(ev.job_context.color_hex);
  return hexToEventStyle(DEFAULT_EVENT_COLOR);
}

// ─── RBC event shape ─────────────────────────────────────────────────────────

interface RBCEvent {
  id: number;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  resource: CalendarEvent;
}

function toRBCEvent(ev: CalendarEvent): RBCEvent {
  return {
    id: ev.id,
    title: ev.title,
    start: new Date(ev.starts_at),
    end: new Date(ev.ends_at),
    allDay: ev.is_all_day,
    resource: ev,
  };
}

// ─── Feed pill ────────────────────────────────────────────────────────────────

function FeedPill({ feed, active, onClick }: { feed: CalendarFeed; active: boolean; onClick: () => void }) {
  const dotColor = feed.color || feed.default_job_context?.color_hex || DEFAULT_EVENT_COLOR;
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition-colors',
        active ? 'bg-stone-100 text-stone-900' : 'text-stone-500 hover:bg-stone-50 hover:text-stone-800',
      )}
    >
      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: dotColor }} />
      <span className="truncate">{feed.name}</span>
    </button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Calendar() {
  const queryClient = useQueryClient();

  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(new Date());
  const [activeFeedId, setActiveFeedId] = useState<number | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);

  const rangeStart = new Date(date.getFullYear(), date.getMonth() - 1, 1).toISOString();
  const rangeEnd = new Date(date.getFullYear(), date.getMonth() + 2, 1).toISOString();

  const { data: feeds = [] } = useQuery({ queryKey: ['calendar-feeds'], queryFn: getFeeds });

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['calendar-events', rangeStart, rangeEnd, activeFeedId],
    queryFn: () => getEvents({ start: rangeStart, end: rangeEnd, ...(activeFeedId ? { feed: activeFeedId } : {}) }),
  });

  const { data: selectedEvent, isLoading: eventDetailLoading } = useQuery({
    queryKey: ['calendar-event-detail', selectedEventId],
    queryFn: () => getEventDetail(selectedEventId!),
    enabled: selectedEventId !== null,
  });

  const feedMap = new Map(feeds.map(f => [f.id, f]));

  const rbcEvents: RBCEvent[] = events
    .filter(ev => {
      const s = new Date(ev.starts_at);
      const e = new Date(ev.ends_at);
      return !isNaN(s.getTime()) && !isNaN(e.getTime());
    })
    .map(toRBCEvent);

  function eventStyleGetter(ev: RBCEvent) {
    const colors = resolveEventColor(ev.resource, feedMap);
    return {
      style: {
        backgroundColor: colors.bg,
        color: colors.text,
        border: 'none',
        borderRadius: '4px',
        opacity: ev.resource.is_cancelled ? 0.45 : 1,
      },
    };
  }

  return (
    <>
      <PageWrapper
        title="Calendar"
        subtitle="Imported ICS feeds — meetings synced on demand."
        action={
          <Button size="sm" onClick={() => setUploadPanelOpen(true)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            Import ICS
          </Button>
        }
      >
        <div className="flex gap-4 h-full relative">
          {/* Left: feed list */}
          <aside className="w-44 flex-shrink-0 space-y-0.5">
            <button
              onClick={() => setActiveFeedId(null)}
              className={cn(
                'w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition-colors mb-1',
                activeFeedId === null ? 'bg-stone-100 text-stone-900' : 'text-stone-500 hover:bg-stone-50 hover:text-stone-800',
              )}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-stone-300 flex-shrink-0" />
              All feeds
            </button>

            {feeds.map(feed => (
              <FeedPill
                key={feed.id}
                feed={feed}
                active={activeFeedId === feed.id}
                onClick={() => setActiveFeedId(activeFeedId === feed.id ? null : feed.id)}
              />
            ))}

            {feeds.length === 0 && (
              <button
                onClick={() => setUploadPanelOpen(true)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs text-stone-400 hover:text-[#EA580C] hover:bg-stone-50 transition-colors mt-2"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Add first feed
              </button>
            )}
          </aside>

          {/* Calendar grid */}
          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="flex items-center justify-center h-64 text-sm text-stone-400">
                Loading events…
              </div>
            ) : (
              <div className="rbc-wrapper h-full">
                <BigCalendar
                  localizer={localizer}
                  events={rbcEvents}
                  view={view}
                  onView={setView}
                  date={date}
                  onNavigate={setDate}
                  defaultView="day"
                  views={['month', 'week', 'day', 'agenda']}
                  eventPropGetter={eventStyleGetter}
                  onSelectEvent={(ev: RBCEvent) => setSelectedEventId(ev.id)}
                  style={{ height: '100%' }}
                  titleAccessor="title"
                  startAccessor="start"
                  endAccessor="end"
                  allDayAccessor="allDay"
                />
              </div>
            )}
          </div>
        </div>
      </PageWrapper>

      <IcsUploadPanel open={uploadPanelOpen} onClose={() => setUploadPanelOpen(false)} />

      {selectedEventId !== null && (selectedEvent || eventDetailLoading) && (
        <EventDetailPanel
          event={selectedEvent ?? { id: selectedEventId } as CalendarEvent}
          isLoading={eventDetailLoading}
          onClose={() => setSelectedEventId(null)}
          onUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
            queryClient.invalidateQueries({ queryKey: ['calendar-event-detail', selectedEventId] });
            setSelectedEventId(null);
          }}
        />
      )}
    </>
  );
}

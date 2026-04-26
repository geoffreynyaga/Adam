import 'react-big-calendar/lib/css/react-big-calendar.css';

import { Calendar as BigCalendar, dateFnsLocalizer, View } from 'react-big-calendar';
import { addDays, endOfWeek, format, getDay, parse, startOfWeek, subDays } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';

import { CalendarSettingsDrawer } from './CalendarSettingsDrawer';
import { CalendarToolbar } from '@/components/calendar/CalendarToolbar';
import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';
import { StagedEventDetailPanel } from '@/components/calendar/StagedEventDetailPanel';
import { Button } from '@/components/ui/Button';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { CalendarSettings, Meeting, StagedCalendarEvent, getCalendarSettings, getMeetingDetail, getMeetings, getStagedEvents } from '@/api/calendar.api';

// ─── Localizer ────────────────────────────────────────────────────────────────

const locales = { 'en-US': enUS };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

const DEFAULT_COLOR = '#78716c';
const STAGED_COLOR = '#a8a29e';

// A meeting is "meeting-ish" if it has attendees, a meet URL, or an organizer.
// Non-meeting-ish events (solo blocks, reminders) render dimmed.
function isMeetingIsh(resource: Meeting | StagedCalendarEvent): boolean {
  const attendees = resource.attendees_json ?? [];
  if (attendees.length > 0) return true;
  if (resource.meeting_url) return true;
  if (resource.organizer_email) return true;
  return false;
}

// ─── Unified event shape for RBC ─────────────────────────────────────────────

type EventKind = 'confirmed' | 'staged';

interface RBCEvent {
  id: number;
  title: string;
  start: Date;
  end: Date;
  kind: EventKind;
  resource: Meeting | StagedCalendarEvent;
}

function meetingToRBCEvent(m: Meeting): RBCEvent {
  return {
    id: m.id,
    title: m.title,
    start: new Date(m.starts_at),
    end: new Date(m.ends_at),
    kind: 'confirmed',
    resource: m,
  };
}

function stagedToRBCEvent(s: StagedCalendarEvent): RBCEvent {
  return {
    // Use a negative id space to avoid clashes with Meeting ids
    id: -s.id,
    title: s.title,
    start: new Date(s.starts_at),
    end: new Date(s.ends_at),
    kind: 'staged',
    resource: s,
  };
}

function isValidRange(start: Date, end: Date) {
  return !isNaN(start.getTime()) && !isNaN(end.getTime());
}

// ─── Range helpers ────────────────────────────────────────────────────────────

function rangeForView(date: Date, view: View): { start: string; end: string } {
  if (view === 'week') {
    const start = startOfWeek(date, { locale: enUS });
    const end = endOfWeek(date, { locale: enUS });
    return { start: start.toISOString(), end: addDays(end, 1).toISOString() };
  }
  // day view: fetch a small buffer so overnight events render cleanly
  const start = subDays(date, 0);
  start.setHours(0, 0, 0, 0);
  const end = addDays(date, 1);
  end.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Calendar() {
  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(new Date());
  // Only Meeting (confirmed) events open the detail panel
  const [selectedMeetingId, setSelectedMeetingId] = useState<number | null>(null);
  const [selectedStagedEvent, setSelectedStagedEvent] = useState<StagedCalendarEvent | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { start: rangeStart, end: rangeEnd } = rangeForView(date, view);

  const { data: meetings = [], isLoading: meetingsLoading } = useQuery({
    queryKey: ['calendar-meetings', rangeStart, rangeEnd],
    queryFn: () => getMeetings({ start: rangeStart, end: rangeEnd }),
  });

  const { data: stagedEvents = [], isLoading: stagedLoading } = useQuery({
    queryKey: ['calendar-staged-events', rangeStart, rangeEnd],
    queryFn: () => getStagedEvents({ start: rangeStart, end: rangeEnd }),
  });

  const { data: selectedMeeting, isLoading: detailLoading } = useQuery({
    queryKey: ['calendar-meeting-detail', selectedMeetingId],
    queryFn: () => getMeetingDetail(selectedMeetingId!),
    enabled: selectedMeetingId !== null,
  });

  const { data: calendarSettings } = useQuery<CalendarSettings>({
    queryKey: ['calendar-settings'],
    queryFn: getCalendarSettings,
  });

  // Confirmed Meeting ids for quick lookup — so we don't double-render a staged
  // event that has already been promoted to a Meeting.
  const confirmedDeviceIds = new Set(meetings.map(m => m.device_event_id));

  const confirmedRBC: RBCEvent[] = meetings
    .filter(m => isValidRange(new Date(m.starts_at), new Date(m.ends_at)))
    .map(meetingToRBCEvent);

  // Only show staged events that have NOT been promoted to a confirmed Meeting
  const stagedRBC: RBCEvent[] = stagedEvents
    .filter(s => !s.is_confirmed && !confirmedDeviceIds.has(s.device_event_id))
    .filter(s => isValidRange(new Date(s.starts_at), new Date(s.ends_at)))
    .map(stagedToRBCEvent);

  const rbcEvents: RBCEvent[] = [...confirmedRBC, ...stagedRBC];

  const isLoading = meetingsLoading || stagedLoading;

  const eventsForCurrentDay = rbcEvents.filter(ev => {
    const d = ev.start;
    return (
      d.getFullYear() === date.getFullYear() &&
      d.getMonth() === date.getMonth() &&
      d.getDate() === date.getDate()
    );
  });
  const noEventsToday = !isLoading && view === 'day' && eventsForCurrentDay.length === 0;

  // Scroll to the first event of the day, or 10 AM if there are none.
  const scrollToTime = React.useMemo(() => {
    const todayEvents = rbcEvents.filter(ev => {
      const d = ev.start;
      return (
        d.getFullYear() === date.getFullYear() &&
        d.getMonth() === date.getMonth() &&
        d.getDate() === date.getDate()
      );
    });
    if (todayEvents.length > 0) {
      const earliest = todayEvents.reduce((a, b) => (a.start < b.start ? a : b));
      // Scroll to 30 min before the first event so it's visible at the top
      const t = new Date(earliest.start);
      t.setMinutes(t.getMinutes() - 30);
      return t;
    }
    const fallback = new Date(date);
    fallback.setHours(10, 0, 0, 0);
    return fallback;
  }, [rbcEvents, date]);

  function eventStyleGetter(ev: RBCEvent) {
    if (ev.kind === 'staged') {
      const meetingIsh = isMeetingIsh(ev.resource);
      return {
        style: {
          backgroundColor: 'transparent',
          color: STAGED_COLOR,
          border: `2px dashed ${STAGED_COLOR}`,
          borderRadius: '4px',
          opacity: meetingIsh ? 0.85 : 0.35,
        },
      };
    }

    const meeting = ev.resource as Meeting;
    const color = meeting.job_context?.color_hex ?? DEFAULT_COLOR;
    const dim = !isMeetingIsh(meeting);
    return {
      style: {
        backgroundColor: dim ? '#e7e5e4' : color,
        color: dim ? '#a8a29e' : '#fff',
        border: 'none',
        borderRadius: '4px',
        opacity: meeting.is_cancelled ? 0.45 : 1,
      },
    };
  }

  function handleSelectEvent(ev: RBCEvent) {
    if (ev.kind === 'confirmed') {
      setSelectedStagedEvent(null);
      setSelectedMeetingId(ev.id);
    } else {
      setSelectedMeetingId(null);
      setSelectedStagedEvent(ev.resource as StagedCalendarEvent);
    }
  }

  return (
    <>
      <PageWrapper
        title="Calendar"
        hideSubtitleOnMobile
        subtitle="Meetings synced from your device."
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSettingsOpen(true)}
            className="px-2 sm:px-3"
            aria-label="Calendar settings"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span className="hidden sm:inline">Settings</span>
          </Button>
        }
      >
        <div className="h-full">
          {isLoading ? (
            <div className="flex items-center justify-center h-64 text-sm text-stone-400">
              Loading meetings...
            </div>
          ) : noEventsToday ? (
            <div className="flex flex-col">
              {React.createElement(CalendarToolbar as React.ComponentType<any>, {
                date,
                view,
                views: ['day', 'week'],
                onNavigate: (action: string) => {
                  if (action === 'PREV') setDate(subDays(date, 1));
                  else if (action === 'NEXT') setDate(addDays(date, 1));
                  else if (action === 'TODAY') setDate(new Date());
                },
                onView: setView,
                label: format(date, 'EEE d MMM'),
              })}
              <div className="flex flex-col items-center justify-center py-20 text-stone-400">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mb-3 opacity-40">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <p className="text-sm font-medium">Nothing on this day</p>
                <p className="mt-1 text-xs opacity-70">Clear calendar — use the time well.</p>
              </div>
            </div>
          ) : (
            <div className="h-full rbc-wrapper">
              <BigCalendar
                localizer={localizer}
                events={rbcEvents}
                view={view}
                onView={setView}
                date={date}
                onNavigate={setDate}
                defaultView="day"
                views={['day', 'week']}
                eventPropGetter={eventStyleGetter}
                onSelectEvent={handleSelectEvent}
                style={{ height: '100%' }}
                titleAccessor="title"
                startAccessor="start"
                endAccessor="end"
                scrollToTime={scrollToTime}
                components={{ toolbar: CalendarToolbar as React.ComponentType<any> }}
              />
            </div>
          )}
        </div>
      </PageWrapper>

      {selectedMeetingId !== null && (selectedMeeting || detailLoading) && (
        <EventDetailPanel
          event={selectedMeeting ?? ({ id: selectedMeetingId } as Meeting)}
          isLoading={detailLoading}
          onClose={() => setSelectedMeetingId(null)}
        />
      )}

      {selectedStagedEvent !== null && (
        <StagedEventDetailPanel
          event={selectedStagedEvent}
          defaultContextSlug={calendarSettings?.default_job_context_slug ?? undefined}
          onClose={() => setSelectedStagedEvent(null)}
        />
      )}

      <CalendarSettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}


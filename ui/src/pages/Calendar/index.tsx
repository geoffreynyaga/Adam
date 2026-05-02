import { addDays, endOfWeek, format, startOfWeek, subDays } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';

import { CalendarSettingsDrawer } from './CalendarSettingsDrawer';
import { CalendarGrid, type CalendarGridEvent, type CalendarView } from '@/components/calendar/CalendarGrid';
import { CalendarToolbar } from '@/components/calendar/CalendarToolbar';
import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';
import { StagedEventDetailPanel } from '@/components/calendar/StagedEventDetailPanel';
import { Button } from '@/components/ui/Button';
import { CalendarGlyph } from '@/components/ui/CalendarGlyph';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { CalendarSettings, Meeting, StagedCalendarEvent, getCalendarSettings, getMeetingDetail, getMeetings, getStagedEvents } from '@/api/calendar.api';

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

function meetingToCalendarEvent(m: Meeting): CalendarGridEvent {
  return {
    id: m.id,
    title: m.title,
    start: new Date(m.starts_at),
    end: new Date(m.ends_at),
    kind: 'confirmed',
    resource: m,
  };
}

function stagedToCalendarEvent(s: StagedCalendarEvent): CalendarGridEvent {
  return {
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

function rangeForView(date: Date, view: CalendarView): { start: string; end: string } {
  if (view === 'week') {
    const start = startOfWeek(date);
    const end = endOfWeek(date);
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
  const [view, setView] = useState<CalendarView>('day');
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

  const confirmedEvents: CalendarGridEvent[] = meetings
    .filter(m => isValidRange(new Date(m.starts_at), new Date(m.ends_at)))
    .map(meetingToCalendarEvent);

  const stagedCalendarEvents: CalendarGridEvent[] = stagedEvents
    .filter(s => !s.is_confirmed && !confirmedDeviceIds.has(s.device_event_id))
    .filter(s => isValidRange(new Date(s.starts_at), new Date(s.ends_at)))
    .map(stagedToCalendarEvent);

  const calendarEvents: CalendarGridEvent[] = [...confirmedEvents, ...stagedCalendarEvents];

  const isLoading = meetingsLoading || stagedLoading;

  const eventsForCurrentDay = calendarEvents.filter(ev => {
    const d = ev.start;
    return (
      d.getFullYear() === date.getFullYear() &&
      d.getMonth() === date.getMonth() &&
      d.getDate() === date.getDate()
    );
  });
  const noEventsToday = !isLoading && view === 'day' && eventsForCurrentDay.length === 0;

  const scrollToTime = React.useMemo(() => {
    const todayEvents = calendarEvents.filter(ev => {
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
  }, [calendarEvents, date]);

  function eventStyleGetter(ev: CalendarGridEvent) {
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

  function handleNavigate(action: 'TODAY' | 'PREV' | 'NEXT') {
    if (action === 'TODAY') {
      setDate(new Date());
      return;
    }

    const delta = view === 'week' ? 7 : 1;
    setDate(current => (action === 'PREV' ? subDays(current, delta) : addDays(current, delta)));
  }

  function handleSelectEvent(ev: CalendarGridEvent) {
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
          ) : (
            <div className="flex flex-col">
              <CalendarToolbar
                date={date}
                view={view}
                views={['day', 'week']}
                onNavigate={handleNavigate}
                onView={setView}
                label={view === 'day' ? format(date, 'EEE d MMM') : format(startOfWeek(date), 'd MMM') + ' - ' + format(endOfWeek(date), 'd MMM')}
              />
              {noEventsToday ? (
                <div className="flex flex-col items-center justify-center py-20 text-stone-400">
                  <CalendarGlyph width={32} height={32} strokeWidth={1.5} className="mb-3 opacity-40" />
                  <p className="text-sm font-medium">Nothing on this day</p>
                  <p className="mt-1 text-xs opacity-70">Clear calendar — use the time well.</p>
                </div>
              ) : (
                <CalendarGrid
                  date={date}
                  events={calendarEvents}
                  eventStyleGetter={eventStyleGetter}
                  onSelectEvent={handleSelectEvent}
                  scrollToTime={scrollToTime}
                  view={view}
                />
              )}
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

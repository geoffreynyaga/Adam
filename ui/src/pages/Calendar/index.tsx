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

function isSameCalendarDay(left: Date, right: Date) {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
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

  const { data: calendarSettings } = useQuery<CalendarSettings>({
    queryKey: ['calendar-settings'],
    queryFn: getCalendarSettings,
  });
  const defaultCalendarId = calendarSettings?.default_device_calendar_id ?? undefined;

  const { data: meetings = [], isLoading: meetingsLoading } = useQuery({
    queryKey: ['calendar-meetings', rangeStart, rangeEnd, defaultCalendarId],
    queryFn: () =>
      getMeetings({
        start: rangeStart,
        end: rangeEnd,
        device_calendar_id: defaultCalendarId,
      }),
  });

  const { data: stagedEvents = [], isLoading: stagedLoading } = useQuery({
    queryKey: ['calendar-staged-events', rangeStart, rangeEnd, defaultCalendarId],
    queryFn: () =>
      getStagedEvents({
        start: rangeStart,
        end: rangeEnd,
        device_calendar_id: defaultCalendarId,
      }),
  });

  const { data: selectedMeeting, isLoading: detailLoading } = useQuery({
    queryKey: ['calendar-meeting-detail', selectedMeetingId],
    queryFn: () => getMeetingDetail(selectedMeetingId!),
    enabled: selectedMeetingId !== null,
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

  const eventsForCurrentDay = calendarEvents.filter(ev => isSameCalendarDay(ev.start, date));
  const noEventsToday = !isLoading && view === 'day' && eventsForCurrentDay.length === 0;
  const now = new Date();
  const upcomingEvents = calendarEvents
    .filter(ev => ev.end >= now)
    .sort((left, right) => left.start.getTime() - right.start.getTime());
  const nextEvent = upcomingEvents[0] ?? null;
  const confirmedCount = calendarEvents.filter(ev => ev.kind === 'confirmed').length;
  const stagedCount = calendarEvents.filter(ev => ev.kind === 'staged').length;

  const scrollToTime = React.useMemo(() => {
    const todayEvents = calendarEvents.filter(ev => isSameCalendarDay(ev.start, date));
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
          backgroundColor: 'rgba(255,255,255,.55)',
          color: meetingIsh ? '#6E6B66' : STAGED_COLOR,
          border: `1px dashed rgba(42,36,64,.22)`,
          borderRadius: '8px',
          opacity: meetingIsh ? 0.85 : 0.35,
        },
      };
    }

    const meeting = ev.resource as Meeting;
    const color = meeting.job_context?.color_hex ?? DEFAULT_COLOR;
    const dim = !isMeetingIsh(meeting);
    const isCurrent = ev.start <= now && ev.end >= now;
    const highlighted = meeting.is_done || isCurrent;
    return {
      style: {
        backgroundColor: highlighted ? '#D83A2E' : dim ? 'rgba(255,255,255,.55)' : color,
        color: dim && !highlighted ? '#6E6B66' : '#fff',
        border: dim && !highlighted ? '1px dashed rgba(42,36,64,.22)' : '1px solid transparent',
        borderRadius: '8px',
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
        mainClassName="flex flex-col gap-4"
        action={
          <Button
            size="sm"
            variant="light"
            onClick={() => setSettingsOpen(true)}
            className="border border-ink/10 bg-surface px-2 text-ink-2 shadow-sm hover:bg-surface-2 sm:px-3"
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
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="card-frost px-4 py-3">
            <p className="eyebrow">Window</p>
            <p className="mt-2 text-2xl text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {view === 'day' ? format(date, 'd MMM') : format(startOfWeek(date), 'd MMM')}
            </p>
            <p className="mt-1 text-xs text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {view === 'day' ? format(date, 'EEEE') : `through ${format(endOfWeek(date), 'd MMM')}`}
            </p>
          </div>
          <div className="card-frost px-4 py-3">
            <p className="eyebrow">Synced</p>
            <p className="mt-2 text-2xl text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {confirmedCount}
              <span className="text-mute"> / {stagedCount}</span>
            </p>
            <p className="mt-1 text-xs text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>confirmed / staged events</p>
          </div>
          <div className="card-frost bg-gradient-to-br from-sky/70 to-white/55 px-4 py-3">
            <p className="eyebrow">Up next</p>
            <p className="mt-2 truncate text-sm font-semibold text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {nextEvent ? nextEvent.title : 'Clear runway'}
            </p>
            <p className="mt-1 text-xs text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>
              {nextEvent ? `${format(nextEvent.start, 'EEE HH:mm')} - ${format(nextEvent.end, 'HH:mm')}` : 'No upcoming event in this view'}
            </p>
          </div>
        </section>

        <div className="h-full">
          {isLoading ? (
            <div className="card-frost flex h-64 items-center justify-center text-sm text-mute">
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
                <div className="card-frost flex flex-col items-center justify-center py-20 text-mute">
                  <CalendarGlyph width={32} height={32} strokeWidth={1.5} className="mb-3 opacity-40" />
                  <p className="text-sm font-medium text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>Nothing on this day</p>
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

import 'react-big-calendar/lib/css/react-big-calendar.css';

import { Calendar as BigCalendar, dateFnsLocalizer, View } from 'react-big-calendar';
import { format, getDay, parse, startOfWeek } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { Meeting, getMeetingDetail, getMeetings } from '@/api/calendar.api';

// ─── Localizer ────────────────────────────────────────────────────────────────

const locales = { 'en-US': enUS };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

const DEFAULT_COLOR = '#78716c';

// ─── RBC event shape ─────────────────────────────────────────────────────────

interface RBCEvent {
  id: number;
  title: string;
  start: Date;
  end: Date;
  resource: Meeting;
}

function toRBCEvent(m: Meeting): RBCEvent {
  return {
    id: m.id,
    title: m.title,
    start: new Date(m.starts_at),
    end: new Date(m.ends_at),
    resource: m,
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Calendar() {
  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(new Date());
  const [selectedMeetingId, setSelectedMeetingId] = useState<number | null>(null);

  const rangeStart = new Date(date.getFullYear(), date.getMonth() - 1, 1).toISOString();
  const rangeEnd = new Date(date.getFullYear(), date.getMonth() + 2, 1).toISOString();

  const { data: meetings = [], isLoading } = useQuery({
    queryKey: ['calendar-meetings', rangeStart, rangeEnd],
    queryFn: () => getMeetings({ start: rangeStart, end: rangeEnd }),
  });

  const { data: selectedMeeting, isLoading: detailLoading } = useQuery({
    queryKey: ['calendar-meeting-detail', selectedMeetingId],
    queryFn: () => getMeetingDetail(selectedMeetingId!),
    enabled: selectedMeetingId !== null,
  });

  const rbcEvents: RBCEvent[] = meetings
    .filter(m => {
      const s = new Date(m.starts_at);
      const e = new Date(m.ends_at);
      return !isNaN(s.getTime()) && !isNaN(e.getTime());
    })
    .map(toRBCEvent);

  function eventStyleGetter(ev: RBCEvent) {
    const color = ev.resource.job_context?.color_hex ?? DEFAULT_COLOR;
    return {
      style: {
        backgroundColor: color,
        color: '#fff',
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
        subtitle="Meetings synced from your device."
      >
        <div className="h-full">
          {isLoading ? (
            <div className="flex items-center justify-center h-64 text-sm text-stone-400">
              Loading meetings...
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
                onSelectEvent={(ev: RBCEvent) => setSelectedMeetingId(ev.id)}
                style={{ height: '100%' }}
                titleAccessor="title"
                startAccessor="start"
                endAccessor="end"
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
    </>
  );
}

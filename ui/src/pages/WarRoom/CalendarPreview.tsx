import { format, startOfDay, endOfDay } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { CalendarEvent, getEventDetail, getEvents } from '@/api/calendar.api';
import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';
import { SectionHeader } from '@/components/ui/SectionHeader';

export function CalendarPreview() {
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);

  const today = new Date();
  const start = startOfDay(today).toISOString();
  const end = endOfDay(today).toISOString();

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['warroom-calendar-events', start],
    queryFn: () => getEvents({ start, end }),
  });

  const { data: selectedEvent, isLoading: detailLoading } = useQuery({
    queryKey: ['calendar-event-detail', selectedEventId],
    queryFn: () => getEventDetail(selectedEventId!),
    enabled: selectedEventId !== null,
  });

  const sorted = [...events].sort(
    (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
  );

  return (
    <>
      <div>
        <SectionHeader title="Today" />

        {isLoading && (
          <div className="space-y-1.5">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-10 bg-stone-100 rounded-md animate-pulse" />
            ))}
          </div>
        )}

        {!isLoading && sorted.length === 0 && (
          <p className="text-xs text-stone-400 px-1 py-2">No meetings today.</p>
        )}

        {!isLoading && sorted.length > 0 && (
          <div className="space-y-1.5">
            {sorted.map(event => {
              const startDate = new Date(event.starts_at);
              const timeFmt = !isNaN(startDate.getTime()) ? format(startDate, 'HH:mm') : '';
              const dotColor = event.job_context?.color_hex ?? '#78716c';
              return (
                <button
                  key={event.id}
                  onClick={() => setSelectedEventId(event.id)}
                  className="w-full flex items-center gap-3 bg-white border border-stone-200 rounded-md px-3 py-2 text-left hover:border-stone-300 hover:bg-stone-50 transition-colors"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span className="text-xs text-stone-400 w-10 flex-shrink-0">{timeFmt}</span>
                  <span className="flex-1 text-sm text-stone-800 truncate">{event.title}</span>
                  {event.is_cancelled && (
                    <span className="text-[10px] text-stone-400 line-through">Cancelled</span>
                  )}
                  {event.meeting_url && (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-stone-300 flex-shrink-0">
                      <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selectedEventId !== null && (selectedEvent || detailLoading) && (
        <EventDetailPanel
          event={selectedEvent ?? { id: selectedEventId } as CalendarEvent}
          isLoading={detailLoading}
          onClose={() => setSelectedEventId(null)}
        />
      )}
    </>
  );
}

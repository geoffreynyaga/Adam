import { endOfDay, format, startOfDay } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { getMeetingDetail, getMeetings, getMeetingSuggestions } from '@/api/calendar.api';
import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';

export function CalendarPreview() {
  const [selectedMeetingId, setSelectedMeetingId] = useState<number | null>(null);

  const today = new Date();
  const start = startOfDay(today).toISOString();
  const end = endOfDay(today).toISOString();

  const { data: meetings = [], isLoading } = useQuery({
    queryKey: ['warroom-calendar-meetings', start, end],
    queryFn: () => getMeetings({ start, end }),
  });

  const { data: pendingSuggestions = [] } = useQuery({
    queryKey: ['meeting-suggestions', 'pending'],
    queryFn: () => getMeetingSuggestions({ status: 'pending' }),
  });

  const pendingByMeeting = pendingSuggestions.reduce<Record<number, number>>((acc, s) => {
    acc[s.meeting] = (acc[s.meeting] ?? 0) + 1;
    return acc;
  }, {});

  const { data: selectedMeeting, isLoading: detailLoading } = useQuery({
    queryKey: ['calendar-meeting-detail', selectedMeetingId],
    queryFn: () => getMeetingDetail(selectedMeetingId!),
    enabled: selectedMeetingId !== null,
  });

  const sorted = [...meetings].sort(
    (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
  );

  return (
    <>
      <section>
        <h2 className="mb-3 text-[13px] font-medium text-ink-2">Meetings</h2>

        {isLoading && <div className="h-10 w-1/3 bg-paper-2" />}

        {!isLoading && sorted.length === 0 && (
          <p className="border-t border-rule pt-3 text-[15px] text-ink-2">None today.</p>
        )}

        {!isLoading &&
          sorted.map((meeting) => {
            const pending = pendingByMeeting[meeting.id] ?? 0;
            return (
              <button
                key={meeting.id}
                type="button"
                onClick={() => setSelectedMeetingId(meeting.id)}
                className="group grid w-full grid-cols-[64px_1fr] gap-x-5 border-t border-rule py-3 text-left transition-colors duration-150 hover:border-rule-2"
              >
                <span className="measure pt-px text-[13px] text-ink-2">
                  {format(new Date(meeting.starts_at), 'HH:mm')}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium text-sumi transition-colors duration-150 group-hover:text-primary">
                    {meeting.title}
                  </span>
                  {pending > 0 && (
                    <span className="measure mt-1 block text-[13px] text-ink-2">
                      {pending === 1 ? '1 action item' : `${pending} action items`}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
      </section>

      {selectedMeeting && (
        <EventDetailPanel
          event={selectedMeeting}
          isLoading={detailLoading}
          onClose={() => setSelectedMeetingId(null)}
        />
      )}
    </>
  );
}

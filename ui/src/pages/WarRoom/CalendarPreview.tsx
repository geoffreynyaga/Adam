import { format, startOfDay, endOfDay } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Meeting, getMeetingDetail, getMeetings, getMeetingSuggestions } from '@/api/calendar.api';
import { EventDetailPanel } from '@/components/calendar/EventDetailPanel';
import { SectionHeader } from '@/components/ui/SectionHeader';

function notesFileName(path: string): string {
  return path.split('/').pop() ?? path;
}

export function CalendarPreview() {
  const [selectedMeetingId, setSelectedMeetingId] = useState<number | null>(null);

  const today = new Date();
  const start = startOfDay(today).toISOString();
  const end = endOfDay(today).toISOString();

  const { data: meetings = [], isLoading } = useQuery({
    queryKey: ['warroom-calendar-meetings', start],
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
            {sorted.map(meeting => {
              const startDate = new Date(meeting.starts_at);
              const timeFmt = !isNaN(startDate.getTime()) ? format(startDate, 'HH:mm') : '';
              const dotColor = meeting.job_context?.color_hex ?? '#78716c';
              const pendingCount = pendingByMeeting[meeting.id] ?? 0;
              return (
                <button
                  key={meeting.id}
                  onClick={() => setSelectedMeetingId(meeting.id)}
                  className="w-full flex items-start gap-3 bg-white border border-stone-200 rounded-md px-3 py-2 text-left hover:border-stone-300 hover:bg-stone-50 transition-colors"
                >
                  <span
                    className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span className="text-xs text-stone-400 w-10 flex-shrink-0 mt-px">{timeFmt}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-stone-800 truncate">{meeting.title}</span>
                    {meeting.notes_file_path && (
                      <span className="block text-[10px] text-stone-400 font-mono truncate mt-0.5">
                        {notesFileName(meeting.notes_file_path)}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5 flex-shrink-0 mt-px">
                    {meeting.is_cancelled && (
                      <span className="text-[10px] text-stone-400 line-through">Cancelled</span>
                    )}
                    {pendingCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-amber-100 text-amber-700 text-[9px] font-bold">
                        {pendingCount}
                      </span>
                    )}
                    {meeting.notes_saved_at && (
                      <span className="text-[10px] text-green-600 font-medium">Notes</span>
                    )}
                    {meeting.meeting_url && (
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-stone-300">
                        <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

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

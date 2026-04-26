import { format } from 'date-fns';

import { Meeting } from '@/api/calendar.api';
import { cn } from '@/lib/utils';

// ─── Attendee chip ────────────────────────────────────────────────────────────

function AttendeeChip({ name, email }: { name?: string; email?: string }) {
  const display = name || email || 'Unknown';
  return (
    <div className="flex items-center gap-2 py-1.5 border-b border-stone-50 last:border-0">
      <div className="min-w-0">
        <p className="text-xs font-medium text-stone-700 truncate">{display}</p>
        {name && email && <p className="text-[10px] text-stone-400 truncate">{email}</p>}
      </div>
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

export function EventDetailPanel({
  event,
  isLoading,
  onClose,
}: {
  event: Meeting;
  isLoading: boolean;
  onClose: () => void;
}) {
  const startDate = event.starts_at ? new Date(event.starts_at) : null;
  const endDate = event.ends_at ? new Date(event.ends_at) : null;
  const startFmt = startDate && !isNaN(startDate.getTime()) ? format(startDate, 'EEE d MMM, HH:mm') : '';
  const endFmt = endDate && !isNaN(endDate.getTime()) ? format(endDate, 'HH:mm') : '';
  const durationMs = startDate && endDate ? endDate.getTime() - startDate.getTime() : 0;
  const durationMin = Math.round(durationMs / 60000);
  const durationLabel = durationMin < 60
    ? `${durationMin}m`
    : `${Math.floor(durationMin / 60)}h${durationMin % 60 ? ` ${durationMin % 60}m` : ''}`;

  const dotColor = event.job_context?.color_hex ?? '#78716c';

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40" onPointerDown={onClose} />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 w-80 bg-white border-l border-stone-200 shadow-xl flex flex-col z-50">
        {/* Header */}
        <div className="flex items-start justify-between px-4 py-4 border-b border-stone-100">
          <div className="flex-1 min-w-0 pr-2 flex items-start gap-2">
            <span
              className="mt-1 w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: dotColor }}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-stone-900 leading-snug">{event.title}</p>
              <p className="text-xs text-stone-400 mt-0.5">
                {startFmt}{endFmt && ` – ${endFmt}`}
                {durationLabel && (
                  <>
                    <span className="ml-1.5 text-stone-300">·</span>
                    <span className="ml-1.5">{durationLabel}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex-shrink-0 p-1 text-stone-400 hover:text-stone-700 transition-colors"
            aria-label="Close"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 text-sm">

          {/* Loading skeleton */}
          {isLoading && (
            <div className="space-y-3 animate-pulse">
              <div className="h-3 bg-stone-100 rounded w-1/3" />
              <div className="h-8 bg-stone-100 rounded w-full" />
              <div className="h-3 bg-stone-100 rounded w-1/4 mt-4" />
              <div className="h-16 bg-stone-100 rounded w-full" />
            </div>
          )}

          {!isLoading && (<>

          {/* Cancelled warning */}
          {event.is_cancelled && (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              This event was cancelled.
            </div>
          )}

          {/* Join meeting */}
          {event.meeting_url && (
            <a
              href={event.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#EA580C] hover:bg-[#C2400A] text-white text-xs font-semibold px-4 py-2.5 transition-colors"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
              </svg>
              Join meeting
            </a>
          )}

          {/* Context */}
          {event.job_context && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">Context</p>
              <span
                className="inline-block px-2 py-0.5 rounded text-xs font-medium"
                style={{ backgroundColor: event.job_context.color_hex + '22', color: event.job_context.color_hex }}
              >
                {event.job_context.name}
              </span>
            </div>
          )}

          {/* Location */}
          {event.location && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">Location</p>
              <p className="text-stone-700 text-xs">{event.location}</p>
            </div>
          )}

          {/* Attendees */}
          {event.attendees_json?.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5">
                Attendees{event.attendees_json.length > 1 ? ` · ${event.attendees_json.length}` : ''}
              </p>
              {event.organizer_email && (
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-stone-50">
                  <p className="text-xs font-medium text-stone-700 truncate">{event.organizer_email}</p>
                  <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded text-blue-700 bg-blue-50">
                    Organizer
                  </span>
                </div>
              )}
              {event.attendees_json.map((a, i) => (
                <AttendeeChip key={i} name={a.name} email={a.email} />
              ))}
            </div>
          )}

          {/* Organizer only (no attendees list) */}
          {!event.attendees_json?.length && event.organizer_email && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">Organizer</p>
              <p className="text-stone-700 text-xs">{event.organizer_email}</p>
            </div>
          )}

          {/* Notes status */}
          {event.notes_saved_at && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">Notes saved</p>
              <p className="text-stone-700 text-xs">
                {format(new Date(event.notes_saved_at), 'EEE d MMM, HH:mm')}
              </p>
              {event.notes_file_path && (
                <p className="text-[10px] text-stone-400 mt-0.5 font-mono break-all">{event.notes_file_path}</p>
              )}
            </div>
          )}

          </>)}
        </div>
      </div>
    </>
  );
}

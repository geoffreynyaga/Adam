import { format } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { CalendarEvent, patchEvent } from '@/api/calendar.api';
import { getTasks } from '@/api/tasks.api';
import { cn } from '@/lib/utils';

// ─── Description helpers ──────────────────────────────────────────────────────

export function cleanDescription(raw: string): string {
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const plain = doc.body.textContent ?? raw;
  return plain.replace(/-::~:~::[\s\S]*?-::~:~::-/g, '').trim();
}

const URL_RE = /https?:\/\/[^\s]+/g;

function LinkedText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push(
      <a
        key={m.index}
        href={m[0]}
        target="_blank"
        rel="noopener noreferrer"
        className="text-orange-600 hover:underline break-all"
      >
        {m[0]}
      </a>
    );
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

// ─── Attendee chip ────────────────────────────────────────────────────────────

const PARTSTAT_LABEL: Record<string, { label: string; color: string }> = {
  ACCEPTED:       { label: 'Accepted', color: 'text-green-700 bg-green-50' },
  DECLINED:       { label: 'Declined', color: 'text-red-600 bg-red-50' },
  TENTATIVE:      { label: 'Maybe',    color: 'text-amber-700 bg-amber-50' },
  'NEEDS-ACTION': { label: 'Pending',  color: 'text-stone-500 bg-stone-100' },
};

function AttendeeChip({ name, email, status }: { name: string; email: string; status: string }) {
  const meta = PARTSTAT_LABEL[status] ?? { label: status || 'Invited', color: 'text-stone-500 bg-stone-100' };
  const display = name || email;
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-stone-50 last:border-0">
      <div className="min-w-0">
        <p className="text-xs font-medium text-stone-700 truncate">{display}</p>
        {name && <p className="text-[10px] text-stone-400 truncate">{email}</p>}
      </div>
      <span className={cn('flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded', meta.color)}>
        {meta.label}
      </span>
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

export function EventDetailPanel({
  event,
  isLoading,
  onClose,
  onUpdated,
}: {
  event: CalendarEvent;
  isLoading: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: () => getTasks() });

  const [taskQuery, setTaskQuery] = useState('');
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);
  const taskPickerRef = useRef<HTMLDivElement>(null);

  const filteredTasks = taskQuery.trim()
    ? tasks.filter(t => t.title.toLowerCase().includes(taskQuery.trim().toLowerCase()))
    : tasks;

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (taskPickerRef.current && !taskPickerRef.current.contains(e.target as Node)) {
        setTaskPickerOpen(false);
        setTaskQuery('');
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const linkMutation = useMutation({
    mutationFn: (taskId: number | null) => patchEvent(event.id, { linked_task_id: taskId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['warroom-calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-event-detail', event.id] });
      onUpdated?.();
    },
  });

  const startDate = event.starts_at ? new Date(event.starts_at) : null;
  const endDate = event.ends_at ? new Date(event.ends_at) : null;
  const startFmt = startDate && !isNaN(startDate.getTime()) ? format(startDate, 'EEE d MMM, HH:mm') : '';
  const endFmt = endDate && !isNaN(endDate.getTime()) ? format(endDate, 'HH:mm') : '';
  const durationMs = startDate && endDate ? endDate.getTime() - startDate.getTime() : 0;
  const durationMin = Math.round(durationMs / 60000);
  const durationLabel = durationMin < 60
    ? `${durationMin}m`
    : `${Math.floor(durationMin / 60)}h${durationMin % 60 ? ` ${durationMin % 60}m` : ''}`;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        onPointerDown={onClose}
      />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 w-80 bg-white border-l border-stone-200 shadow-xl flex flex-col z-50">
        {/* Header */}
        <div className="flex items-start justify-between px-4 py-4 border-b border-stone-100">
          <div className="flex-1 min-w-0 pr-2">
            <p className="text-sm font-semibold text-stone-900 leading-snug">{event.title}</p>
            <p className="text-xs text-stone-400 mt-0.5">
              {startFmt} – {endFmt}
              {durationLabel && (
                <>
                  <span className="ml-1.5 text-stone-300">·</span>
                  <span className="ml-1.5">{durationLabel}</span>
                </>
              )}
            </p>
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
              <div className="h-3 bg-stone-100 rounded w-1/3 mt-4" />
              <div className="h-24 bg-stone-100 rounded w-full" />
            </div>
          )}

          {!isLoading && (<>

          {/* Status warnings */}
          {(event.is_cancelled || event.is_missing_from_latest_import) && (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 space-y-0.5">
              {event.is_cancelled && <p>This event was cancelled.</p>}
              {event.is_missing_from_latest_import && <p>Not found in the latest import.</p>}
            </div>
          )}

          {/* Meeting link */}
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

          {/* Description */}
          {event.description && (() => {
            const cleaned = cleanDescription(event.description);
            return cleaned ? (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">Description</p>
                <p className="text-stone-600 text-xs leading-relaxed whitespace-pre-line">
                  <LinkedText text={cleaned} />
                </p>
              </div>
            ) : null;
          })()}

          {/* Organizer + attendees */}
          {(event.organizer_email || !!event.attendee_count) && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5">
                Participants{event.attendee_count ? ` · ${event.attendee_count}` : ''}
              </p>
              {event.organizer_email && (
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-stone-50">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-stone-700 truncate">{event.organizer_email}</p>
                  </div>
                  <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded text-blue-700 bg-blue-50">
                    Organizer
                  </span>
                </div>
              )}
              {event.attendees_json?.map(a => (
                <AttendeeChip key={a.email} name={a.cn} email={a.email} status={a.status} />
              ))}
            </div>
          )}

          {/* Linked task */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5">Linked task</p>
            {event.linked_task ? (
              <div className="flex items-center justify-between gap-2 border border-stone-200 rounded-lg px-3 py-2">
                <span className="text-xs text-stone-700 truncate">{event.linked_task.title}</span>
                <button
                  onClick={() => linkMutation.mutate(null)}
                  className="flex-shrink-0 text-[10px] text-stone-400 hover:text-red-500 transition-colors font-medium"
                >
                  Unlink
                </button>
              </div>
            ) : (
              <div ref={taskPickerRef} className="relative">
                <input
                  type="text"
                  placeholder="Search tasks…"
                  value={taskQuery}
                  onChange={e => { setTaskQuery(e.target.value); setTaskPickerOpen(true); }}
                  onFocus={() => setTaskPickerOpen(true)}
                  className="w-full border border-stone-200 rounded-lg px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                />
                {taskPickerOpen && (
                  <div className="absolute left-0 right-0 z-20 mt-1 bg-white border border-stone-200 rounded-lg shadow-lg overflow-hidden">
                    <div className="overflow-y-auto max-h-48 py-1">
                      {filteredTasks.length > 0 ? (
                        filteredTasks.map(t => (
                          <button
                            key={t.id}
                            type="button"
                            onPointerDown={e => e.preventDefault()}
                            onClick={() => {
                              linkMutation.mutate(Number(t.id));
                              setTaskPickerOpen(false);
                              setTaskQuery('');
                            }}
                            className="w-full flex items-start gap-2 px-3 py-2 text-left text-xs text-stone-700 hover:bg-stone-50 transition-colors"
                          >
                            <span className="flex-1 truncate">{t.title}</span>
                          </button>
                        ))
                      ) : (
                        <p className="px-3 py-2 text-xs text-stone-400">No matching tasks.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {linkMutation.isPending && <p className="text-[10px] text-stone-400 mt-1">Saving…</p>}
          </div>

          </>)}
        </div>
      </div>
    </>
  );
}

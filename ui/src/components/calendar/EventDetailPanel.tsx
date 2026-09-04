import {
  AddMeetingNotesPayload,
  Meeting,
  MeetingSuggestion,
  acceptMeeting,
  addContactAlias,
  addMeetingNotes,
  approveMeetingSuggestion,
  dismissMeetingSuggestion,
  getMeetingSuggestions,
  markMeetingUnattended,
  patchMeetingAttendees,
  renameMeetingNotesFile,
  saveContact,
  searchNoteFiles,
  updateContactEmail,
  updateMeetingSettings,
} from '@/api/calendar.api';
import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getJobContexts } from '@/api/contexts.api';
import { cn } from '@/lib/utils';
import { validateAttendeeInput } from './attendeeHelpers';
import { getEventTimeRange } from './eventTimeRange';
import { format } from 'date-fns';

// ─── Suggestion item ──────────────────────────────────────────────────────────

function SuggestionItem({
  suggestion,
  meetingId,
}: {
  suggestion: MeetingSuggestion;
  meetingId: number;
}) {
  const qc = useQueryClient();
  const [excerptOpen, setExcerptOpen] = useState(false);

  const approve = useMutation({
    mutationFn: () => approveMeetingSuggestion(suggestion.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['event-suggestions', meetingId] });
      qc.invalidateQueries({ queryKey: ['meeting-suggestions'] });
    },
  });

  const dismiss = useMutation({
    mutationFn: () => dismissMeetingSuggestion(suggestion.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['event-suggestions', meetingId] });
      qc.invalidateQueries({ queryKey: ['meeting-suggestions'] });
    },
  });

  const busy = approve.isPending || dismiss.isPending;

  return (
    <div className="py-2 border-b border-stone-50 last:border-0">
      <p className="text-xs font-medium text-stone-800 leading-snug">{suggestion.title}</p>

      {suggestion.description && (
        <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
          {suggestion.description}
        </p>
      )}

      {suggestion.source_excerpt && (
        <div className="mt-1">
          <button
            onClick={() => setExcerptOpen((v) => !v)}
            className="text-[10px] text-stone-400 hover:text-stone-600 flex items-center gap-1 transition-colors"
          >
            <svg
              width="9"
              height="9"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className={`transition-transform ${excerptOpen ? 'rotate-90' : ''}`}
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
            Source
          </button>
          {excerptOpen && (
            <blockquote className="mt-1 pl-2 border-l-2 border-stone-200 text-[10px] text-stone-500 italic leading-relaxed">
              {suggestion.source_excerpt}
            </blockquote>
          )}
        </div>
      )}

      {suggestion.status === 'pending' && (
        <div className="flex items-center gap-1.5 mt-1.5">
          <button
            onClick={() => approve.mutate()}
            disabled={busy}
            className="text-[11px] font-medium px-2 py-0.5 rounded bg-stone-900 text-white hover:bg-stone-700 transition-colors disabled:opacity-50"
          >
            Approve
          </button>
          <button
            onClick={() => dismiss.mutate()}
            disabled={busy}
            className="text-[11px] font-medium px-2 py-0.5 rounded border border-stone-200 text-stone-500 hover:text-stone-700 hover:bg-stone-50 transition-colors disabled:opacity-50"
          >
            Dismiss
          </button>
        </div>
      )}

      {suggestion.status === 'approved' && (
        <p className="text-[10px] text-green-600 mt-1">
          Approved{suggestion.resulting_task_id ? ` · Task #${suggestion.resulting_task_id}` : ''}
        </p>
      )}
    </div>
  );
}

// ─── Attendee chip ────────────────────────────────────────────────────────────

type AttendeeStatus = 'confirmed' | 'tentative' | 'declined';

function classifyStatus(raw?: string): AttendeeStatus {
  if (!raw) return 'tentative';
  const s = raw.toLowerCase();
  if (s === 'accepted' || s === 'confirmed') return 'confirmed';
  if (s === 'declined' || s === 'rejected') return 'declined';
  return 'tentative';
}

function AttendeeChip({
  name,
  email,
  status,
  contact,
  contextSlug,
}: {
  name?: string;
  email?: string;
  status?: string;
  contact?: Meeting['counterparties'][number] | null;
  contextSlug?: string;
}) {
  const display = name || email || 'Unknown';
  const classified = classifyStatus(status);
  const [acting, setActing] = useState(false);
  const [done, setDone] = useState<'saved' | 'updated' | null>(null);
  const [existingName, setExistingName] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [showEmailInput, setShowEmailInput] = useState(false);

  // The address we'd hand to the backend, falling back to the name field for
  // calendar clients that stuff the address there.
  const offerableEmail = email || (display.includes('@') ? display : '');
  const hasEmailToOffer = offerableEmail.length > 0;

  async function handleSave() {
    if (acting) return;
    setActing(true);
    try {
      const result = await saveContact({
        full_name: display,
        email: offerableEmail,
        context_slug: contextSlug,
      });
      if (result.already_exists) {
        setExistingName(result.full_name);
      }
      setDone('saved');
    } finally {
      setActing(false);
    }
  }

  async function handleUpdate() {
    if (!contact || acting || !hasEmailToOffer) return;
    setActing(true);
    try {
      await updateContactEmail(contact.id, offerableEmail);
      setDone('updated');
    } finally {
      setActing(false);
    }
  }

  async function handleSetEmailManually() {
    if (!contact || acting || !emailInput.trim()) return;
    setActing(true);
    try {
      await updateContactEmail(contact.id, emailInput.trim());
      setDone('updated');
    } finally {
      setActing(false);
    }
  }

  async function handleConfirmAlias() {
    if (!contact || acting || !name) return;
    setActing(true);
    try {
      await addContactAlias(contact.id, contact.aliases ?? '', name);
      setDone('updated');
    } finally {
      setActing(false);
    }
  }

  return (
    <div
      className={cn(
        'flex items-start justify-between gap-2 py-1.5 border-b border-stone-50 last:border-0',
        classified === 'declined' && 'opacity-40',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className={cn(
              'text-xs font-medium truncate',
              classified === 'tentative' ? 'text-stone-500' : 'text-stone-700',
            )}
          >
            {display}
          </p>
          {classified === 'declined' && (
            <span className="flex-shrink-0 text-[9px] font-semibold text-stone-400 uppercase tracking-wide">
              declined
            </span>
          )}
          {classified === 'tentative' && (
            <span className="flex-shrink-0 text-[9px] font-semibold text-stone-400 uppercase tracking-wide">
              ?
            </span>
          )}
        </div>
        {name && email && <p className="text-[10px] text-stone-400 truncate">{email}</p>}

        {/* Exact match — already linked. Offer to set primary email if missing. */}
        {contact && !contact.is_fuzzy && !done && (
          <div className="flex items-center gap-1.5 mt-0.5">
            <p className="text-[10px] text-blue-500">
              Contact: {contact.full_name}
              {contact.handle ? ` (@${contact.handle})` : ''}
            </p>
            {!contact.email && hasEmailToOffer && (
              <>
                <span className="text-[10px] text-stone-300">·</span>
                <button
                  onClick={handleUpdate}
                  disabled={acting}
                  className="text-[10px] text-stone-400 hover:text-stone-700 underline underline-offset-2 transition-colors disabled:opacity-50"
                >
                  {acting ? 'Saving...' : '+ Set email'}
                </button>
              </>
            )}
          </div>
        )}

        {/* Fuzzy match — offer to merge email into the contact, or confirm by name */}
        {contact && contact.is_fuzzy && !done && (
          <div className="flex items-center gap-1.5 mt-0.5">
            <p className="text-[10px] text-stone-500">{contact.full_name}</p>
            <span className="text-[10px] text-stone-300">·</span>
            {hasEmailToOffer ? (
              <button
                onClick={handleUpdate}
                disabled={acting}
                className="text-[10px] text-stone-400 hover:text-stone-700 underline underline-offset-2 transition-colors disabled:opacity-50"
              >
                {acting ? 'Merging...' : `Merge into ${contact.full_name}?`}
              </button>
            ) : (
              <button
                onClick={handleConfirmAlias}
                disabled={acting}
                className="text-[10px] text-stone-400 hover:text-stone-700 underline underline-offset-2 transition-colors disabled:opacity-50"
              >
                {acting ? 'Confirming...' : `Confirm as ${contact.full_name}?`}
              </button>
            )}
          </div>
        )}

        {/* No match — save as new contact */}
        {!contact && !done && (
          <button
            onClick={handleSave}
            disabled={acting}
            className="text-[10px] text-stone-400 hover:text-stone-600 mt-0.5 disabled:opacity-50"
          >
            {acting ? 'Saving...' : '+ Save as contact'}
          </button>
        )}

        {done === 'saved' && (
          <p className="text-[10px] text-green-600 mt-0.5">
            {existingName ? `Already saved as ${existingName}` : 'Saved'}
          </p>
        )}
        {done === 'updated' && <p className="text-[10px] text-green-600 mt-0.5">Updated</p>}
      </div>
    </div>
  );
}

// ─── Attendee adder (confirmed meetings) ─────────────────────────────────────

type Attendee = { email?: string; name?: string; status?: string };

function AttendeeAdder({
  meetingId,
  attendees,
  contextSlug,
  onUpdated,
}: {
  meetingId: number;
  attendees: Attendee[];
  contextSlug?: string;
  onUpdated: (updated: Attendee[]) => void;
}) {
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [addError, setAddError] = useState('');
  const [contactNote, setContactNote] = useState('');

  const patch = useMutation({
    mutationFn: (updated: Attendee[]) => patchMeetingAttendees(meetingId, updated),
    onSuccess: (updated) => {
      onUpdated(updated.attendees_json);
      setNewName('');
      setNewEmail('');
      setAddError('');
    },
  });

  function handleAdd() {
    const { name, email, error } = validateAttendeeInput(newName, newEmail, attendees);
    if (error) {
      setAddError(error);
      return;
    }
    setAddError('');
    setContactNote('');

    patch.mutate([...attendees, { name: name || undefined, email: email || undefined }]);

    const fullName = name || (email ? email.split('@')[0] : 'Unknown');
    saveContact({
      full_name: fullName,
      email,
      ...(contextSlug ? { context_slug: contextSlug } : {}),
    })
      .then((result) => {
        setContactNote(
          result.already_exists ? `Contact exists: ${result.full_name}` : 'Saved to contacts',
        );
        setTimeout(() => setContactNote(''), 3000);
      })
      .catch(() => {});
  }

  function handleRemove(index: number) {
    patch.mutate(attendees.filter((_, i) => i !== index));
  }

  return (
    <div className="mt-2 pt-2 border-t border-stone-100 space-y-1">
      {attendees.map((a, i) => (
        <div key={i} className="flex items-center justify-between gap-2 py-0.5">
          <span className="text-xs text-stone-600 truncate">
            {a.name || a.email || 'Unknown'}
            {a.name && a.email && <span className="text-stone-400 ml-1">({a.email})</span>}
          </span>
          <button
            onClick={() => handleRemove(i)}
            className="flex-shrink-0 text-stone-300 hover:text-red-400 transition-colors"
            aria-label="Remove attendee"
          >
            <svg
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      ))}
      <input
        type="text"
        placeholder="Name"
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        className="w-full text-xs border border-stone-200 rounded px-2 py-1.5 focus:outline-none focus:border-stone-400"
      />
      <input
        type="email"
        placeholder="Email"
        value={newEmail}
        onChange={(e) => setNewEmail(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
        className="w-full text-xs border border-stone-200 rounded px-2 py-1.5 focus:outline-none focus:border-stone-400"
      />
      {addError && <p className="text-[10px] text-red-500">{addError}</p>}
      {contactNote && <p className="text-[10px] text-green-600">{contactNote}</p>}
      <button
        onClick={handleAdd}
        disabled={patch.isPending}
        className="w-full text-xs border border-stone-200 rounded px-2 py-1.5 text-stone-600 hover:bg-stone-50 transition-colors disabled:opacity-50"
      >
        {patch.isPending ? 'Saving...' : '+ Add attendee'}
      </button>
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
  const { startFmt, endFmt, durationLabel } = getEventTimeRange(event.starts_at, event.ends_at);

  const dotColor = event.job_context?.color_hex ?? '#78716c';
  const qc = useQueryClient();

  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [notePathQuery, setNotePathQuery] = useState('');
  const [selectedNotePath, setSelectedNotePath] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameFilename, setRenameFilename] = useState('');
  const [attendeesEditOpen, setAttendeesEditOpen] = useState(false);
  const [localAttendees, setLocalAttendees] = useState(event.attendees_json ?? []);
  const [unattendedState, setUnattendedState] = useState<'idle' | 'marked' | 'undone'>('idle');
  const [suggestionPollAttempts, setSuggestionPollAttempts] = useState(0);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Staged edits for the meeting's context and type flags. Reset whenever a
  // different meeting is opened; explicit Save button commits them.
  const [ctxSlug, setCtxSlug] = useState<string | null>(event.job_context?.slug ?? null);
  const [oneOnOne, setOneOnOne] = useState(event.is_one_on_one);
  const [recurring, setRecurring] = useState(event.is_recurring);

  useEffect(() => {
    setCtxSlug(event.job_context?.slug ?? null);
    setOneOnOne(event.is_one_on_one);
    setRecurring(event.is_recurring);
    setRenameOpen(false);
    setRenameFilename(event.notes_file_path.split('/').pop() ?? '');
    setSuggestionPollAttempts(0);
    // Reset only when switching meetings, not on every background refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  useEffect(() => {
    setSuggestionPollAttempts(0);
  }, [event.notes_saved_at]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const { data: contexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const settingsDirty =
    (event.job_context?.slug ?? null) !== ctxSlug ||
    event.is_one_on_one !== oneOnOne ||
    event.is_recurring !== recurring;

  const saveSettings = useMutation({
    mutationFn: () =>
      updateMeetingSettings(event.id, {
        job_context_slug: ctxSlug,
        is_one_on_one: oneOnOne,
        is_recurring: recurring,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-meeting-detail', event.id] });
    },
  });

  const updateDone = useMutation({
    mutationFn: () => updateMeetingSettings(event.id, { is_done: !event.is_done }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-meeting-detail', event.id] });
      qc.invalidateQueries({ queryKey: ['calendar-meetings'] });
    },
  });

  const renameNotes = useMutation({
    mutationFn: () => renameMeetingNotesFile(event.id, renameFilename),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-meeting-detail', event.id] });
      qc.invalidateQueries({ queryKey: ['calendar-meetings'] });
      setRenameOpen(false);
    },
  });

  function handleAttendeesUpdated(updated: typeof localAttendees) {
    setLocalAttendees(updated);
    qc.invalidateQueries({ queryKey: ['calendar-meeting-detail', event.id] });
  }

  const unattendedMutation = useMutation({
    mutationFn: () => markMeetingUnattended(event.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-meeting-detail', event.id] });
      setUnattendedState('marked');
      undoTimerRef.current = setTimeout(() => {
        setUnattendedState('idle');
      }, 4000);
    },
  });

  const saveNotes = useMutation({
    mutationFn: () => {
      const payload: AddMeetingNotesPayload = { notes_markdown: notesDraft };
      if (selectedNotePath.trim()) {
        payload.notes_file_path = selectedNotePath.trim();
      }
      return addMeetingNotes(event.id, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-meeting-detail', event.id] });
      qc.invalidateQueries({ queryKey: ['event-suggestions', event.id] });
      setNotesDraft('');
      setNotePathQuery('');
      setSelectedNotePath('');
      setNotesOpen(false);
      setSuggestionPollAttempts(0);
    },
  });

  // Debounce so we hit the search endpoint once typing settles, not on every
  // keystroke. The endpoint walks the notes tree (slow on S3), so per-keystroke
  // requests are expensive.
  const [debouncedNotePathQuery, setDebouncedNotePathQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedNotePathQuery(notePathQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [notePathQuery]);

  const trimmedNotePathQuery = debouncedNotePathQuery;
  const { data: notePathMatches = [] } = useQuery({
    queryKey: ['note-search', trimmedNotePathQuery],
    queryFn: () => searchNoteFiles(trimmedNotePathQuery),
    enabled: notesOpen && trimmedNotePathQuery.length >= 2,
  });

  const suggestionsQuery = useQuery({
    queryKey: ['event-suggestions', event.id],
    queryFn: () => getMeetingSuggestions({ meeting: event.id }),
    enabled: !isLoading && !!event.notes_saved_at,
  });
  const suggestions = suggestionsQuery.data ?? [];
  const refetchSuggestions = suggestionsQuery.refetch;
  const suggestionsFetching = suggestionsQuery.isFetching;

  useEffect(() => {
    if (!event.notes_saved_at || suggestions.length > 0 || suggestionPollAttempts >= 5) {
      return;
    }
    const timer = setTimeout(
      () => {
        setSuggestionPollAttempts((attempts) => attempts + 1);
        refetchSuggestions();
      },
      suggestionPollAttempts === 0 ? 2000 : 6000,
    );
    return () => clearTimeout(timer);
  }, [event.notes_saved_at, suggestionPollAttempts, suggestions.length, refetchSuggestions]);

  const suggestionsActive = !!event.notes_saved_at;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40" onPointerDown={onClose} />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 w-80 bg-surface border-l border-stone-200 shadow-xl flex flex-col z-50">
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
                {startFmt}
                {endFmt && ` – ${endFmt}`}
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
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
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

          {!isLoading && (
            <>
              {/* Cancelled warning */}
              {event.is_cancelled && (
                <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                  This event was cancelled.
                </div>
              )}

              <button
                onClick={() => updateDone.mutate()}
                disabled={updateDone.isPending}
                className={cn(
                  'w-full rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50',
                  event.is_done
                    ? 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100'
                    : 'border-stone-200 bg-surface text-stone-700 hover:bg-stone-50',
                )}
              >
                {updateDone.isPending ? 'Saving...' : event.is_done ? 'Reopen meeting' : 'Mark done'}
              </button>

              {/* I wasn't there link */}
              {event.focus_session?.status === 'completed' && (
                <div className="flex items-center gap-2">
                  {unattendedState === 'idle' && (
                    <button
                      onClick={() => unattendedMutation.mutate()}
                      disabled={unattendedMutation.isPending}
                      className="text-[11px] text-stone-400 hover:text-stone-600 transition-colors disabled:opacity-50"
                    >
                      I wasn't there
                    </button>
                  )}
                  {unattendedState === 'marked' && (
                    <>
                      <span className="text-[11px] text-stone-500">Marked unattended</span>
                      <span className="text-stone-300 text-[11px]">·</span>
                      <button
                        onClick={() => {
                          if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                          acceptMeeting(event.id)
                            .then(() => {
                              qc.invalidateQueries({
                                queryKey: ['calendar-meeting-detail', event.id],
                              });
                            })
                            .catch(() => {});
                          setUnattendedState('idle');
                        }}
                        className="text-[11px] text-stone-500 hover:text-stone-800 underline transition-colors"
                      >
                        Undo
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Join meeting */}
              {event.meeting_url && (
                <a
                  href={event.meeting_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#D83A2E] hover:bg-[#B92E24] text-white text-xs font-semibold px-4 py-2.5 transition-colors"
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="23 7 16 12 23 17 23 7" />
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                  </svg>
                  Join meeting
                </a>
              )}

              {/* Context + meeting type (editable, explicit save) */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
                  Context
                </p>
                {!ctxSlug && (
                  <p className="text-[10px] text-amber-600">
                    No context set. Pick one so notes file in the right place.
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {contexts.map((ctx) => {
                    const active = ctxSlug === ctx.slug;
                    return (
                      <button
                        key={ctx.id}
                        onClick={() => setCtxSlug(active ? null : ctx.slug)}
                        className={cn(
                          'px-2.5 py-1 rounded text-xs font-medium border transition-colors',
                          active
                            ? 'text-white border-transparent'
                            : 'text-stone-600 border-stone-200 hover:border-stone-300',
                        )}
                        style={
                          active ? { backgroundColor: ctx.colorHex, borderColor: ctx.colorHex } : {}
                        }
                      >
                        {ctx.name}
                      </button>
                    );
                  })}
                </div>

                {/* 1-on-1 toggle */}
                <button
                  onClick={() => setOneOnOne((v) => !v)}
                  className="flex items-center justify-between w-full py-1.5"
                >
                  <div className="text-left">
                    <p className="text-xs font-medium text-stone-700">1-on-1</p>
                    <p className="text-[10px] text-stone-400 mt-0.5">
                      Saves to the contact meeting log when there is a single matched attendee.
                    </p>
                  </div>
                  <div
                    className={`w-8 h-4 rounded-full flex-shrink-0 transition-colors flex items-center px-0.5 ml-4 ${oneOnOne ? 'bg-[#D83A2E]' : 'bg-stone-200'}`}
                  >
                    <div
                      className={`w-3 h-3 rounded-full bg-surface shadow transition-transform ${oneOnOne ? 'translate-x-4' : 'translate-x-0'}`}
                    />
                  </div>
                </button>

                {/* Recurring toggle */}
                <button
                  onClick={() => setRecurring((v) => !v)}
                  className="flex items-center justify-between w-full py-1.5"
                >
                  <div className="text-left">
                    <p className="text-xs font-medium text-stone-700">Recurring</p>
                    <p className="text-[10px] text-stone-400 mt-0.5">
                      All occurrences share one note file with no date in the filename.
                    </p>
                  </div>
                  <div
                    className={`w-8 h-4 rounded-full flex-shrink-0 transition-colors flex items-center px-0.5 ml-4 ${recurring ? 'bg-[#D83A2E]' : 'bg-stone-200'}`}
                  >
                    <div
                      className={`w-3 h-3 rounded-full bg-surface shadow transition-transform ${recurring ? 'translate-x-4' : 'translate-x-0'}`}
                    />
                  </div>
                </button>

                {settingsDirty && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => saveSettings.mutate()}
                      disabled={saveSettings.isPending}
                      className="text-[11px] font-medium px-3 py-1 rounded bg-stone-900 text-white hover:bg-stone-700 transition-colors disabled:opacity-50"
                    >
                      {saveSettings.isPending ? 'Saving...' : 'Save changes'}
                    </button>
                    <button
                      onClick={() => {
                        setCtxSlug(event.job_context?.slug ?? null);
                        setOneOnOne(event.is_one_on_one);
                        setRecurring(event.is_recurring);
                      }}
                      className="text-[11px] text-stone-400 hover:text-stone-700 transition-colors"
                    >
                      Reset
                    </button>
                  </div>
                )}
                {saveSettings.isError && (
                  <p className="text-[10px] text-red-500">Failed to save. Try again.</p>
                )}
              </div>

              {/* Location */}
              {event.location && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">
                    Location
                  </p>
                  <p className="text-stone-700 text-xs">{event.location}</p>
                </div>
              )}

              {/* Attendees */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
                    Attendees
                    {event.attendees_json?.length > 0 ? ` · ${event.attendees_json.length}` : ''}
                  </p>
                  <button
                    onClick={() => setAttendeesEditOpen((v) => !v)}
                    className="text-[10px] text-stone-500 hover:text-stone-800 transition-colors"
                  >
                    {attendeesEditOpen ? 'Done' : 'Edit'}
                  </button>
                </div>

                {event.organizer_email && (
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-stone-50">
                    <p className="text-xs font-medium text-stone-700 truncate">
                      {event.organizer_email}
                    </p>
                    <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded text-blue-700 bg-blue-50">
                      Organizer
                    </span>
                  </div>
                )}

                {!attendeesEditOpen &&
                  (event.attendees_json ?? []).map((a, i) => {
                    const aEmail = a.email?.toLowerCase() ?? '';
                    const aName = a.name?.toLowerCase() ?? '';
                    const contact =
                      (event.counterparties ?? []).find((c) => {
                        if (c.matched_email) {
                          return c.matched_email === aEmail || c.matched_email === aName;
                        }
                        return aName !== '' && c.full_name.toLowerCase() === aName;
                      }) ?? null;
                    return (
                      <AttendeeChip
                        key={i}
                        name={a.name}
                        email={a.email}
                        status={a.status}
                        contact={contact}
                        contextSlug={event.job_context?.slug}
                      />
                    );
                  })}

                {!attendeesEditOpen && !event.attendees_json?.length && !event.organizer_email && (
                  <p className="text-xs text-stone-400">No attendees synced.</p>
                )}

                {attendeesEditOpen && (
                  <AttendeeAdder
                    meetingId={event.id}
                    attendees={localAttendees}
                    contextSlug={event.job_context?.slug}
                    onUpdated={handleAttendeesUpdated}
                  />
                )}
              </div>

              {/* Notes */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
                    Notes
                  </p>
                  <button
                    onClick={() => {
                      setNotesOpen((v) => !v);
                      setNotesDraft('');
                      setNotePathQuery('');
                      setSelectedNotePath('');
                    }}
                    className="text-[10px] text-stone-500 hover:text-stone-800 transition-colors"
                  >
                    {event.notes_saved_at ? 'Add more' : 'Add notes'}
                  </button>
                </div>

                {(event.notes_saved_at || event.notes_file_path) && !notesOpen && (
                  <>
                    {event.notes_saved_at && (
                      <p className="text-stone-700 text-xs">
                        Last notes added {format(new Date(event.notes_saved_at), 'EEE d MMM, HH:mm')}
                      </p>
                    )}
                    {event.notes_file_path && (
                      <div className="mt-1.5 rounded-md border border-stone-200 bg-stone-50 p-2">
                        {renameOpen ? (
                          <div className="space-y-1.5">
                            <input
                              value={renameFilename}
                              onChange={(e) => setRenameFilename(e.target.value)}
                              className="w-full rounded border border-stone-200 bg-surface px-2 py-1.5 text-xs text-stone-800 focus:outline-none focus:ring-1 focus:ring-stone-400"
                              aria-label="Notes filename"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => renameNotes.mutate()}
                                disabled={renameNotes.isPending || !renameFilename.trim()}
                                className="text-[10px] font-medium text-stone-700 hover:text-stone-900 disabled:opacity-40"
                              >
                                {renameNotes.isPending ? 'Renaming...' : 'Rename file'}
                              </button>
                              <button
                                onClick={() => {
                                  setRenameOpen(false);
                                  setRenameFilename(event.notes_file_path.split('/').pop() ?? '');
                                }}
                                className="text-[10px] text-stone-400 hover:text-stone-700"
                              >
                                Cancel
                              </button>
                            </div>
                            {renameNotes.isError && (
                              <p className="text-[10px] text-red-500">
                                {(renameNotes.error as Error).message}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 break-all font-mono text-[10px] text-stone-500">
                              {event.notes_file_path}
                            </p>
                            <button
                              onClick={() => setRenameOpen(true)}
                              className="flex-shrink-0 text-[10px] text-stone-500 hover:text-stone-800"
                            >
                              Rename
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {notesOpen && (
                  <div className="mt-1.5 space-y-2">
                    <div className="space-y-1.5 rounded-md border border-stone-200 bg-stone-50 p-2">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
                        Target file
                      </p>
                      <input
                        value={notePathQuery}
                        onChange={(e) => setNotePathQuery(e.target.value)}
                        placeholder="Search existing note file..."
                        className="w-full rounded border border-stone-200 bg-surface px-2 py-1.5 text-xs text-stone-800 focus:outline-none focus:ring-1 focus:ring-stone-400"
                      />
                      {selectedNotePath && (
                        <div className="flex items-center justify-between gap-2 rounded border border-stone-200 bg-surface px-2 py-1.5">
                          <p className="min-w-0 flex-1 truncate font-mono text-[10px] text-stone-600">
                            {selectedNotePath}
                          </p>
                          <button
                            onClick={() => setSelectedNotePath('')}
                            className="text-[10px] text-stone-400 hover:text-stone-700 transition-colors"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                      {!selectedNotePath &&
                        trimmedNotePathQuery.length >= 2 &&
                        notePathMatches.length > 0 && (
                          <div className="max-h-32 overflow-y-auto rounded border border-stone-200 bg-surface">
                            {notePathMatches.slice(0, 8).map((path) => (
                              <button
                                key={path}
                                onClick={() => {
                                  setSelectedNotePath(path);
                                  setNotePathQuery(path);
                                }}
                                className="block w-full truncate border-b border-stone-100 px-2 py-1.5 text-left font-mono text-[10px] text-stone-600 hover:bg-stone-50 last:border-b-0"
                              >
                                {path}
                              </button>
                            ))}
                          </div>
                        )}
                      {!selectedNotePath &&
                        trimmedNotePathQuery.length >= 2 &&
                        notePathMatches.length === 0 && (
                          <p className="text-[10px] text-stone-400">No matching note files.</p>
                        )}
                      <p className="text-[10px] text-stone-400">
                        Leave blank to let the backend choose a path from meeting context.
                      </p>
                    </div>
                    <textarea
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Paste meeting summary here..."
                      rows={6}
                      className="w-full text-xs text-stone-800 bg-stone-50 border border-stone-200 rounded-md p-2 resize-none focus:outline-none focus:ring-1 focus:ring-stone-400 font-mono"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => saveNotes.mutate()}
                        disabled={saveNotes.isPending || !notesDraft.trim()}
                        className="text-[11px] font-medium px-3 py-1 rounded bg-stone-900 text-white hover:bg-stone-700 transition-colors disabled:opacity-50"
                      >
                        {saveNotes.isPending ? 'Saving...' : 'Save notes'}
                      </button>
                      <button
                        onClick={() => {
                          setNotesOpen(false);
                          setNotesDraft('');
                          setNotePathQuery('');
                          setSelectedNotePath('');
                        }}
                        className="text-[11px] text-stone-400 hover:text-stone-700 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                    {saveNotes.isError && (
                      <p className="text-[10px] text-red-500">Failed to save notes.</p>
                    )}
                  </div>
                )}
              </div>

              {/* AI suggestions */}
              {suggestionsActive && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5">
                    Action items
                    {suggestions.filter((s) => s.status === 'pending').length > 0 && (
                      <span className="ml-1.5 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-amber-100 text-amber-700 text-[9px] font-bold">
                        {suggestions.filter((s) => s.status === 'pending').length}
                      </span>
                    )}
                  </p>
                  {suggestions.length === 0 && (suggestionsFetching || suggestionPollAttempts < 5) && (
                    <div className="rounded-md border border-amber-100 bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
                      Extracting action items...
                    </div>
                  )}
                  {suggestions.length === 0 && !suggestionsFetching && suggestionPollAttempts >= 5 && (
                    <p className="text-[11px] text-stone-400">No action items extracted.</p>
                  )}
                  {suggestions.length > 0 && (
                    <div>
                      {suggestions.map((s) => (
                        <SuggestionItem key={s.id} suggestion={s} meetingId={event.id} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

import {
  AcceptMeetingResponse,
  SaveNotesPayload,
  StagedCalendarEvent,
  acceptStagedEvent,
  patchStagedEventAttendees,
  saveStagedEventNotes,
} from '@/api/calendar.api';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createMood } from '@/api/mood.api';
import { getJobContexts } from '@/api/contexts.api';
import { getProjects } from '@/api/tasks.api';
import { validateAttendeeInput } from './attendeeHelpers';
import { getEventTimeRange } from './eventTimeRange';

// ─── Sub-components ────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5">
      {children}
    </p>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex-shrink-0 p-1 transition-colors text-stone-400 hover:text-stone-700"
      aria-label="Close"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center flex-shrink-0 gap-1 p-1 text-xs transition-colors text-stone-400 hover:text-stone-700"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="15 18 9 12 15 6" />
      </svg>
      Back
    </button>
  );
}

// ─── Attendee editor ───────────────────────────────────────────────────────────

type Attendee = { email?: string; name?: string; status?: string };

function AttendeeEditor({
  eventId,
  attendees,
  onAttendeesChange,
}: {
  eventId: number;
  attendees: Attendee[];
  onAttendeesChange: (updated: Attendee[]) => void;
}) {
  const queryClient = useQueryClient();
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [addError, setAddError] = useState('');

  const patchMutation = useMutation({
    mutationFn: (updated: Attendee[]) => patchStagedEventAttendees(eventId, updated),
    onSuccess: (updated) => {
      onAttendeesChange(updated.attendees_json);
      queryClient.invalidateQueries({ queryKey: ['calendar-staged-events'] });
    },
  });

  function handleAdd() {
    const { name, email, error } = validateAttendeeInput(newName, newEmail, attendees);
    if (error) {
      setAddError(error);
      return;
    }

    setAddError('');
    const updated = [...attendees, { name: name || undefined, email: email || undefined }];
    patchMutation.mutate(updated);
    setNewName('');
    setNewEmail('');
  }

  function handleRemove(index: number) {
    const updated = attendees.filter((_, i) => i !== index);
    patchMutation.mutate(updated);
  }

  return (
    <div>
      <SectionLabel>
        Attendees{attendees.length > 0 ? ` · ${attendees.length}` : ''}
      </SectionLabel>

      {attendees.length === 0 && (
        <p className="mb-2 text-xs text-stone-400">No attendees synced.</p>
      )}

      {attendees.map((a, i) => (
        <div key={i} className="flex items-center justify-between gap-2 py-1.5 border-b border-stone-50 last:border-0">
          <div className="min-w-0">
            {a.name && <p className="text-xs font-medium truncate text-stone-700">{a.name}</p>}
            {a.email && <p className="text-[10px] text-stone-400 truncate">{a.email}</p>}
            {!a.name && !a.email && <p className="text-xs text-stone-400">Unknown</p>}
          </div>
          <button
            onClick={() => handleRemove(i)}
            className="flex-shrink-0 text-stone-300 hover:text-red-400 transition-colors p-0.5"
            aria-label="Remove attendee"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      ))}

      <div className="mt-2 space-y-1">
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
        <button
          onClick={handleAdd}
          disabled={patchMutation.isPending}
          className="w-full text-xs border border-stone-200 rounded px-2 py-1.5 text-stone-600 hover:bg-stone-50 transition-colors disabled:opacity-50"
        >
          {patchMutation.isPending ? 'Saving...' : '+ Add attendee'}
        </button>
      </div>
    </div>
  );
}

// ─── Notes form ───────────────────────────────────────────────────────────────

function NotesForm({
  event,
  onSaved,
  onBack,
  defaultContextSlug,
}: {
  event: StagedCalendarEvent;
  onSaved: (result: AcceptMeetingResponse) => void;
  onBack: () => void;
  defaultContextSlug?: string;
}) {
  const queryClient = useQueryClient();

  const { data: contexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const { data: allProjects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: getProjects,
  });

  const [contextSlug, setContextSlug] = useState(defaultContextSlug ?? '');
  const [projectId, setProjectId] = useState<number | null>(null);
  const [isOneOnOne, setIsOneOnOne] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [notes, setNotes] = useState('');
  const [projectQuery, setProjectQuery] = useState('');
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

  const visibleProjects = allProjects.filter(
    (p) =>
      (!contextSlug || !p.context || p.context.slug === contextSlug) &&
      (!projectQuery || p.title.toLowerCase().includes(projectQuery.toLowerCase())),
  );

  const selectedProject = allProjects.find((p) => p.id === projectId) ?? null;

  const saveNotesMutation = useMutation({
    mutationFn: async (payload: SaveNotesPayload) => {
      await saveStagedEventNotes(event.id, payload);
      return acceptStagedEvent(event.id);
    },
    onSuccess: (acceptResult) => {
      queryClient.invalidateQueries({ queryKey: ['calendar-staged-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-meetings'] });
      onSaved(acceptResult);
    },
  });

  function handleSave() {
    if (!contextSlug) return;
    saveNotesMutation.mutate({
      notes_markdown: notes,
      job_context_slug: contextSlug,
      project_id: projectId ?? null,
      is_one_on_one: isOneOnOne,
      is_recurring: isRecurring,
    });
  }

  const saveError = saveNotesMutation.isError
    ? (saveNotesMutation.error as Error).message
    : '';

  return (
    <div className="flex-1 px-4 py-3 space-y-4 overflow-y-auto text-sm">
      <p className="text-xs text-stone-500">
        Paste the Gemini summary, choose where it belongs, then save it to your notes vault.
      </p>

      {/* Notes textarea */}
      <div>
        <SectionLabel>Summary</SectionLabel>
        <textarea
          rows={8}
          placeholder="Paste the Gemini meeting summary here..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3 py-2 text-xs border rounded resize-none border-stone-200 focus:outline-none focus:border-stone-400"
        />
      </div>

      {/* Context chips */}
      <div>
        <SectionLabel>Context</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {contexts.map((ctx) => (
            <button
              key={ctx.id}
              onClick={() => {
                setContextSlug(ctx.slug);
                setProjectId(null);
              }}
              className={[
                'px-2.5 py-1 rounded text-xs font-medium border transition-colors',
                contextSlug === ctx.slug
                  ? 'text-white border-transparent'
                  : 'text-stone-600 border-stone-200 hover:border-stone-300',
              ].join(' ')}
              style={
                contextSlug === ctx.slug
                  ? { backgroundColor: ctx.colorHex, borderColor: ctx.colorHex }
                  : {}
              }
            >
              {ctx.name}
            </button>
          ))}
        </div>
        {!contextSlug && saveNotesMutation.isError && (
          <p className="text-[10px] text-red-500 mt-1">Select a context before saving.</p>
        )}
      </div>

      {/* Project dropdown */}
      <div>
        <SectionLabel>Project</SectionLabel>
        <button
          onClick={() => setProjectDropdownOpen((v) => !v)}
          className="flex items-center justify-between w-full px-3 py-2 text-xs transition-colors border rounded border-stone-200 hover:border-stone-300"
        >
          <span className={selectedProject ? 'text-stone-700' : 'text-stone-400'}>
            {selectedProject ? selectedProject.title : 'None'}
          </span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className={`transition-transform ${projectDropdownOpen ? 'rotate-180' : ''}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {projectDropdownOpen && (
          <div className="overflow-hidden border border-t-0 rounded-b border-stone-200">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-stone-100">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-shrink-0 text-stone-400">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Search projects..."
                value={projectQuery}
                onChange={(e) => setProjectQuery(e.target.value)}
                autoFocus
                className="flex-1 text-xs focus:outline-none"
              />
            </div>
            <button
              onClick={() => { setProjectId(null); setProjectDropdownOpen(false); }}
              className={`w-full text-left text-xs px-3 py-2 hover:bg-stone-50 flex items-center justify-between ${projectId === null ? 'text-stone-900 font-medium' : 'text-stone-500'}`}
            >
              None
              {projectId === null && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#D83A2E" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>
              )}
            </button>
            {visibleProjects.map((p) => (
              <button
                key={p.id}
                onClick={() => { setProjectId(p.id); setProjectDropdownOpen(false); setProjectQuery(''); }}
                className={`w-full text-left text-xs px-3 py-2 hover:bg-stone-50 flex items-center justify-between ${projectId === p.id ? 'text-stone-900 font-medium' : 'text-stone-600'}`}
              >
                <span className="truncate">{p.title}</span>
                {projectId === p.id && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#D83A2E" strokeWidth="2.5" strokeLinecap="round" className="flex-shrink-0"><polyline points="20 6 9 17 4 12" /></svg>
                )}
              </button>
            ))}
            {visibleProjects.length === 0 && projectQuery && (
              <p className="text-[10px] text-stone-400 px-3 py-2">No projects match "{projectQuery}"</p>
            )}
          </div>
        )}
      </div>

      {/* 1-on-1 toggle */}
      <button
        onClick={() => setIsOneOnOne((v) => !v)}
        className="flex items-center justify-between w-full py-2 border-t border-stone-100"
      >
        <div className="text-left">
          <p className="text-xs font-medium text-stone-700">1-on-1</p>
          <p className="text-[10px] text-stone-400 mt-0.5">
            Saves to the contact meeting log when there is a single matched attendee.
          </p>
        </div>
        <div className={`w-8 h-4 rounded-full flex-shrink-0 transition-colors flex items-center px-0.5 ml-4 ${isOneOnOne ? 'bg-[#D83A2E]' : 'bg-stone-200'}`}>
          <div className={`w-3 h-3 rounded-full bg-surface shadow transition-transform ${isOneOnOne ? 'translate-x-4' : 'translate-x-0'}`} />
        </div>
      </button>

      <button
        onClick={() => setIsRecurring((v) => !v)}
        className="flex items-center justify-between w-full py-2 border-t border-stone-100"
      >
        <div className="text-left">
          <p className="text-xs font-medium text-stone-700">Recurring</p>
          <p className="text-[10px] text-stone-400 mt-0.5">
            Reuses one persistent note file for matching future occurrences.
          </p>
        </div>
        <div className={`w-8 h-4 rounded-full flex-shrink-0 transition-colors flex items-center px-0.5 ml-4 ${isRecurring ? 'bg-[#D83A2E]' : 'bg-stone-200'}`}>
          <div className={`w-3 h-3 rounded-full bg-surface shadow transition-transform ${isRecurring ? 'translate-x-4' : 'translate-x-0'}`} />
        </div>
      </button>

      {saveError && (
        <p className="text-xs text-red-500">{saveError}</p>
      )}

      <button
        onClick={handleSave}
        disabled={!contextSlug || saveNotesMutation.isPending}
        className="w-full rounded-lg bg-stone-900 hover:bg-stone-700 disabled:opacity-40 text-white text-xs font-semibold px-4 py-2.5 transition-colors"
      >
        {saveNotesMutation.isPending ? 'Saving...' : 'Save notes and accept'}
      </button>

      <button
        onClick={onBack}
        className="w-full py-1 text-xs transition-colors text-stone-400 hover:text-stone-600"
      >
        Cancel
      </button>
    </div>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────

interface PostMeetingMoodPromptProps {
  meetingId: number;
  onDone: () => void;
}

function PostMeetingMoodPrompt({ meetingId, onDone }: PostMeetingMoodPromptProps) {
  const [score, setScore] = React.useState<number | null>(null);
  const [energy, setEnergy] = React.useState<number | null>(null);
  const pendingRef = React.useRef<{ score: number | null; energy: number | null }>({ score: null, energy: null });

  const save = useMutation({
    mutationFn: (payload: { score: number | null; energy: number | null }) =>
      createMood({
        score: payload.score,
        energy: payload.energy,
        role: 'post',
        meeting: meetingId,
        source_kind: 'meeting_post_capture',
      }),
    onSuccess: () => onDone(),
  });

  function handlePillClick(kind: 'score' | 'energy', val: number) {
    if (kind === 'score') {
      setScore(val);
      pendingRef.current.score = val;
    } else {
      setEnergy(val);
      pendingRef.current.energy = val;
    }
    const { score: s, energy: e } = pendingRef.current;
    if (s !== null && e !== null) {
      save.mutate({ score: s, energy: e });
    }
  }

  const pills = [0, 1, 2, 3, 4, 5];

  return (
    <div className="px-4 py-4 border-t border-stone-100 bg-stone-50">
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs font-semibold text-stone-800">How did that meeting feel?</p>
        <button
          onClick={onDone}
          className="text-[10px] text-stone-400 hover:text-stone-600 transition-colors ml-2"
        >
          Skip
        </button>
      </div>

      <div className="space-y-2">
        <div>
          <p className="text-[10px] text-stone-400 mb-1.5">Mood</p>
          <div className="flex gap-1">
            {pills.map((v) => (
              <button
                key={v}
                onClick={() => handlePillClick('score', v)}
                className={[
                  'flex-1 py-1.5 rounded text-xs font-medium transition-colors',
                  score === v
                    ? 'bg-stone-900 text-white'
                    : 'bg-surface border border-stone-200 text-stone-600 hover:border-stone-400',
                ].join(' ')}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[10px] text-stone-400 mb-1.5">Energy</p>
          <div className="flex gap-1">
            {pills.map((v) => (
              <button
                key={v}
                onClick={() => handlePillClick('energy', v)}
                className={[
                  'flex-1 py-1.5 rounded text-xs font-medium transition-colors',
                  energy === v
                    ? 'bg-stone-900 text-white'
                    : 'bg-surface border border-stone-200 text-stone-600 hover:border-stone-400',
                ].join(' ')}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {save.isPending && (
        <p className="text-[10px] text-stone-400 mt-2">Saving...</p>
      )}
    </div>
  );
}

export function StagedEventDetailPanel({
  event: initialEvent,
  onClose,
  defaultContextSlug,
}: {
  event: StagedCalendarEvent;
  onClose: () => void;
  defaultContextSlug?: string;
}) {
  const [mode, setMode] = useState<'detail' | 'notes'>('detail');
  // Track attendees locally so edits reflect immediately without a full refetch
  const [attendees, setAttendees] = useState(initialEvent.attendees_json);
  const [savedAsConfirmed, setSavedAsConfirmed] = useState(false);
  const [acceptResult, setAcceptResult] = useState<AcceptMeetingResponse | null>(null);
  const [showMoodPrompt, setShowMoodPrompt] = useState(false);
  const queryClient = useQueryClient();

  const acceptMutation = useMutation({
    mutationFn: () => acceptStagedEvent(initialEvent.id),
    onSuccess: (data) => {
      setAcceptResult(data);
      setSavedAsConfirmed(true);
      queryClient.invalidateQueries({ queryKey: ['calendar-meetings'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-staged-events'] });
      if (data.meeting_ended) {
        setShowMoodPrompt(true);
      }
    },
  });

  const event = { ...initialEvent, attendees_json: attendees };

  const { startFmt, endFmt, durationLabel } = getEventTimeRange(event.starts_at, event.ends_at);

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40" onPointerDown={onClose} />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 z-50 flex flex-col bg-surface border-l shadow-xl w-80 border-stone-200">

        {/* Header */}
        <div className="flex items-start justify-between px-4 py-4 border-b border-stone-100">
          <div className="flex items-start flex-1 min-w-0 gap-2 pr-2">
            {mode === 'notes' ? (
              <BackButton onClick={() => setMode('detail')} />
            ) : (
              <div className="flex items-start min-w-0 gap-2">
                {/* Dashed staging indicator */}
                <span className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0 border-2 border-dashed border-stone-400" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug text-stone-900">{event.title}</p>
                  <p className="text-xs text-stone-400 mt-0.5">
                    {startFmt}{endFmt && ` – ${endFmt}`}
                    {durationLabel && (
                      <>
                        <span className="ml-1.5 text-stone-300">·</span>
                        <span className="ml-1.5">{durationLabel}</span>
                      </>
                    )}
                  </p>
                  <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-500">
                    Staged
                  </span>
                </div>
              </div>
            )}

            {mode === 'notes' && (
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug text-stone-900">Add notes</p>
                <p className="text-xs text-stone-400 mt-0.5 truncate">{event.title}</p>
              </div>
            )}
          </div>
          <CloseButton onClick={onClose} />
        </div>

        {/* Body */}
        {mode === 'detail' && (
          <div className="flex-1 px-4 py-3 space-y-4 overflow-y-auto text-sm">

            {savedAsConfirmed && (
              <div className="px-3 py-2 text-xs border rounded-md text-emerald-700 bg-emerald-50 border-emerald-200">
                Notes saved. This event is now confirmed.
              </div>
            )}

            {event.is_cancelled && (
              <div className="px-3 py-2 text-xs border rounded-md text-amber-700 bg-amber-50 border-amber-200">
                This event was cancelled.
              </div>
            )}

            {event.meeting_url && (
              <a
                href={event.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#D83A2E] hover:bg-[#B92E24] text-white text-xs font-semibold px-4 py-2.5 transition-colors"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
                </svg>
                Join meeting
              </a>
            )}

            {event.location && (
              <div>
                <SectionLabel>Location</SectionLabel>
                <p className="text-xs text-stone-700">{event.location}</p>
              </div>
            )}

            {event.organizer_email && (
              <div>
                <SectionLabel>Organizer</SectionLabel>
                <p className="text-xs text-stone-700">{event.organizer_email}</p>
              </div>
            )}

            <AttendeeEditor
              eventId={event.id}
              attendees={attendees}
              onAttendeesChange={setAttendees}
            />

            <div className="pt-2 space-y-2 border-t border-stone-100">
              {acceptMutation.isError && (
                <p className="text-[10px] text-red-500">
                  {(acceptMutation.error as Error).message}
                </p>
              )}
              <button
                onClick={() => acceptMutation.mutate()}
                disabled={acceptMutation.isPending}
                className="w-full rounded-lg bg-stone-900 hover:bg-stone-700 text-white text-xs font-semibold px-3 py-2.5 transition-colors disabled:opacity-50"
              >
                {acceptMutation.isPending ? 'Accepting...' : 'Accept'}
              </button>
              <button
                onClick={() => setMode('notes')}
                className="w-full text-center text-xs text-stone-400 hover:text-stone-600 transition-colors py-0.5"
              >
                Add notes first
              </button>
            </div>

            {showMoodPrompt && acceptResult && (
              <PostMeetingMoodPrompt
                meetingId={acceptResult.id}
                onDone={() => setShowMoodPrompt(false)}
              />
            )}
          </div>
        )}

        {mode === 'notes' && (
          <NotesForm
            event={event}
            defaultContextSlug={defaultContextSlug}
            onBack={() => setMode('detail')}
            onSaved={(acceptResult) => {
              setAcceptResult(acceptResult);
              setSavedAsConfirmed(true);
              setMode('detail');
              if (acceptResult.meeting_ended) {
                setShowMoodPrompt(true);
              }
            }}
          />
        )}
      </div>
    </>
  );
}

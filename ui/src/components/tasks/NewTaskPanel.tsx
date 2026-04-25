import { AnimatePresence, motion } from 'framer-motion';
import { createTask, getProjects } from '@/api/tasks.api';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiProject } from '@/api/tasks.api';
import type { JobContextSetting } from '@/types';
import { cn } from '@/lib/utils';
import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';

// ─── Types ────────────────────────────────────────────────────────────────────

type JobContext = string;

interface ApiContact {
  id: number;
  full_name: string;
  handle: string | null;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
  organisation?: { name: string } | null;
}

const PRIORITY_META: Record<number, { label: string; color: string }> = {
  1: { label: 'Boss',   color: '#DC2626' },
  2: { label: 'Boss',   color: '#DC2626' },
  3: { label: 'Elite',  color: '#D97706' },
  4: { label: 'Minion', color: '#6B7280' },
  5: { label: 'Minion', color: '#6B7280' },
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function FieldLabel({ children }: { children: string }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5"
       style={{ fontFamily: 'Syne, ui-sans-serif' }}>
      {children}
    </p>
  );
}

function TextInput({ value, onChange, placeholder, autoFocus }: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      autoFocus={autoFocus}
      className="w-full rounded-lg border border-stone-200 px-3 py-2 text-base text-stone-900 transition-colors placeholder:text-stone-300 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
    />
  );
}

function ProjectOption({
  project,
  selected,
  onSelect,
}: {
  project: ApiProject;
  selected: boolean;
  onSelect: (project: ApiProject) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(project)}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors',
        selected ? 'bg-orange-50 text-stone-900' : 'text-stone-700 hover:bg-stone-50',
      )}
    >
      <span className="flex-1 min-w-0 truncate">{project.title}</span>
      {selected && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#EA580C]">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
    </button>
  );
}

function CollaboratorOption({
  contact,
  selected,
  onToggle,
}: {
  contact: ApiContact;
  selected: boolean;
  onToggle: (id: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(contact.id)}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors',
        selected ? 'bg-orange-50 text-stone-900' : 'text-stone-700 hover:bg-stone-50',
      )}
    >
      <div className="flex-1 min-w-0">
        <p className="truncate">{contact.full_name}</p>
        <p className="text-xs truncate text-stone-400">{contact.handle ?? 'No handle'}</p>
      </div>
      {selected && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#EA580C]">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
    </button>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface NewTaskPanelProps {
  open: boolean;
  onClose: () => void;
}

export function NewTaskPanel({ open, onClose }: NewTaskPanelProps) {
  const queryClient = useQueryClient();
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  // ── Form state ──────────────────────────────────────────────────────────────
  const [title, setTitle]               = useState('');
  const [jobContext, setJobContext]      = useState<JobContext | ''>('');
  const [projectId, setProjectId]       = useState<number | null>(null);
  const [projectQuery, setProjectQuery] = useState('');
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [priority, setPriority]         = useState(3);
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [estHours, setEstHours]         = useState('0');
  const [estMinutes, setEstMinutes]     = useState('15');
  const [collaboratorQuery, setCollaboratorQuery] = useState('');
  const [collaboratorPickerOpen, setCollaboratorPickerOpen] = useState(false);
  const [collaboratorIds, setCollaboratorIds] = useState<number[]>([]);
  const [error, setError]               = useState('');
  const collaboratorPickerRef = useRef<HTMLDivElement>(null);

  // ── Data ────────────────────────────────────────────────────────────────────
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: getProjects,
    enabled: open,
  });

  const { data: allContacts = [] } = useQuery({
    queryKey: ['people'],
    queryFn: getPeopleList,
    enabled: open,
  });

  const { data: jobContextOptions = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: open,
  });

  // Active context: project's context takes precedence over selected context
  const selectedProject = projects.find(p => p.id === projectId) ?? null;
  const activeContext = selectedProject?.context?.slug ?? jobContext;

  // Projects filtered to selected job context
  const filteredProjects = jobContext
    ? projects.filter(p => p.context?.slug === jobContext)
    : projects;

  const searchableProjects = useMemo(() => {
    const query = projectQuery.trim().toLowerCase();
    if (!query) return filteredProjects;
    return filteredProjects.filter(project => project.title.toLowerCase().includes(query));
  }, [filteredProjects, projectQuery]);

  // Contacts filtered to active context
  const filteredContacts = useMemo(() =>
    activeContext
      ? allContacts.filter((c: ApiContact) => c.context?.slug === activeContext)
      : [],
    [allContacts, activeContext],
  );

  const searchableContacts = useMemo(() => {
    const query = collaboratorQuery.trim().toLowerCase();
    if (!query) return filteredContacts;
    return filteredContacts.filter((contact: ApiContact) => {
      return contact.full_name.toLowerCase().includes(query)
        || (contact.handle ?? '').toLowerCase().includes(query)
        || (contact.organisation?.name ?? '').toLowerCase().includes(query);
    });
  }, [collaboratorQuery, filteredContacts]);

  const selectedContacts = filteredContacts.filter((contact: ApiContact) => collaboratorIds.includes(contact.id));

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (collaboratorPickerRef.current && !collaboratorPickerRef.current.contains(event.target as Node)) {
        setCollaboratorPickerOpen(false);
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(max-width: 639px)');
    const updateViewport = () => {
      setIsMobileViewport(mediaQuery.matches);
      setViewportHeight(mediaQuery.matches ? Math.round(window.visualViewport?.height ?? window.innerHeight) : null);
    };

    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      mediaQuery.removeEventListener('change', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  // ── Mutation ────────────────────────────────────────────────────────────────
  const mutation = useMutation({
    mutationFn: createTask,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      handleClose();
    },
    onError: () => setError('Could not save task. Please try again.'),
  });

  // ── Handlers ────────────────────────────────────────────────────────────────
  function handleClose() {
    onClose();
    // Reset after animation finishes
    setTimeout(() => {
      setTitle(''); setJobContext(''); setProjectId(null); setPriority(3);
      setProjectQuery(''); setProjectPickerOpen(false);
      setDeadlineDate(''); setDeadlineTime(''); setEstHours('0'); setEstMinutes('15');
      setCollaboratorQuery(''); setCollaboratorPickerOpen(false);
      setCollaboratorIds([]); setError('');
    }, 300);
  }

  function handleProjectSelect(project: ApiProject) {
    setProjectId(project.id);
    setProjectQuery(project.title);
    setProjectPickerOpen(false);
    setCollaboratorQuery('');
    setCollaboratorIds([]);
  }

  function clearProjectSelection() {
    setProjectId(null);
    setProjectQuery('');
    setProjectPickerOpen(false);
    setCollaboratorQuery('');
    setCollaboratorIds([]);
  }

  function toggleCollaborator(id: number) {
    setCollaboratorIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }

  function clearCollaborators() {
    setCollaboratorIds([]);
    setCollaboratorQuery('');
    setCollaboratorPickerOpen(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setError('Title is required.'); return; }
    if (!jobContext)    { setError('Select a job context.'); return; }

    const parsedHours = Number.parseInt(estHours || '0', 10);
    const parsedMinutes = Number.parseInt(estMinutes || '0', 10);
    const safeHours = Number.isNaN(parsedHours) ? 0 : Math.max(parsedHours, 0);
    const safeMinutes = Number.isNaN(parsedMinutes) ? 0 : Math.max(parsedMinutes, 0);
    const estimatedMinutes = (safeHours * 60) + safeMinutes;

    if (estimatedMinutes > 120) {
      setError('Tasks must be estimated at 2 hours or less. Split larger work into smaller tasks.');
      return;
    }

    setError('');
    let deadline: string | null = null;
    if (deadlineDate) {
      deadline = deadlineTime
        ? `${deadlineDate}T${deadlineTime}:00`
        : `${deadlineDate}T23:59:00`;
    }

    mutation.mutate({
      title: title.trim(),
      context_slug: jobContext,
      priority,
      project_id:       projectId ?? null,
      collaborator_ids: collaboratorIds.length ? collaboratorIds : undefined,
      deadline,
      estimated_minutes: estimatedMinutes || undefined,
    });
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-40 bg-black/20"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
          />

          {/* Panel */}
          <motion.div
            className="fixed right-0 top-0 z-50 flex w-full max-w-full flex-col bg-white shadow-xl sm:inset-y-0 sm:w-[420px] sm:max-w-[420px]"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
          >
            {/* Header */}
            <div className="flex items-center justify-between flex-shrink-0 px-4 py-5 border-b border-stone-100 sm:px-6">
              <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                New Task
              </p>
              <button
                onClick={handleClose}
                className="p-1 -mr-1 transition-colors text-stone-400 hover:text-stone-700"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 sm:px-6">

              {/* Title */}
              <div>
                <FieldLabel>Title *</FieldLabel>
                <TextInput
                  value={title}
                  onChange={setTitle}
                  placeholder="Start with a verb — Review, Submit, Call…"
                  autoFocus={!isMobileViewport}
                />
              </div>

              {/* Job context */}
              <div>
                <FieldLabel>Context *</FieldLabel>
                {contextsLoading ? (
                  <div className="flex gap-2">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="flex-1 h-8 rounded-lg bg-stone-100 animate-pulse" />
                    ))}
                  </div>
                ) : jobContextOptions.length === 0 ? (
                  <p className="text-xs italic text-stone-400">No contexts configured. Add one in admin.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(jobContextOptions as JobContextSetting[]).map(ctx => (
                      <button
                        key={ctx.slug}
                        type="button"
                        onClick={() => {
                          setJobContext(ctx.slug);
                          clearProjectSelection();
                          setCollaboratorIds([]);
                        }}
                        className={cn(
                          'flex-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                          jobContext === ctx.slug
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300',
                        )}
                      >
                        {ctx.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Project */}
              <div>
                <FieldLabel>Project (optional)</FieldLabel>
                <div className="relative">
                  <input
                    type="text"
                    value={projectQuery}
                    onChange={e => {
                      setProjectQuery(e.target.value);
                      setProjectPickerOpen(true);
                      if (selectedProject && e.target.value !== selectedProject.title) {
                        setProjectId(null);
                      }
                    }}
                    onFocus={() => setProjectPickerOpen(true)}
                    placeholder={jobContext ? 'Search projects in this context' : 'Choose a context to narrow projects'}
                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 pr-20 text-base text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
                  />
                  {projectId !== null && (
                    <button
                      type="button"
                      onClick={clearProjectSelection}
                      className="absolute px-2 py-1 text-xs transition-colors -translate-y-1/2 rounded-md right-2 top-1/2 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                    >
                      Clear
                    </button>
                  )}

                  {projectPickerOpen && (
                    <div className="absolute left-0 right-0 z-10 mt-2 overflow-hidden bg-white border rounded-lg shadow-lg border-stone-200">
                      <button
                        type="button"
                        onClick={clearProjectSelection}
                        className={cn(
                          'w-full border-b border-stone-100 px-3 py-2 text-left text-sm transition-colors',
                          projectId === null ? 'bg-stone-50 text-stone-900' : 'text-stone-500 hover:bg-stone-50 hover:text-stone-800',
                        )}
                      >
                        No project
                      </button>

                      <div className="py-1 overflow-y-auto max-h-56">
                        {searchableProjects.length > 0 ? (
                          searchableProjects.map(project => (
                            <ProjectOption
                              key={project.id}
                              project={project}
                              selected={project.id === projectId}
                              onSelect={handleProjectSelect}
                            />
                          ))
                        ) : (
                          <p className="px-3 py-2 text-sm text-stone-400">
                            No matching projects.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Priority */}
              <div>
                <FieldLabel>Priority</FieldLabel>
                <div className="flex gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map(p => {
                    const meta = PRIORITY_META[p];
                    const active = priority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={cn(
                          'flex-1 py-2 rounded-lg border text-xs font-semibold transition-colors flex flex-col items-center gap-0.5',
                          active
                            ? 'border-transparent text-white'
                            : 'bg-white border-stone-200 text-stone-500 hover:border-stone-300',
                        )}
                        style={active ? { backgroundColor: meta.color, borderColor: meta.color } : {}}
                      >
                        <span>{p}</span>
                        <span className="text-[9px] font-bold uppercase tracking-wide opacity-80">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Deadline */}
              <div>
                <FieldLabel>Deadline (optional)</FieldLabel>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={e => setDeadlineDate(e.target.value)}
                    className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-base text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
                  />
                  <input
                    type="time"
                    value={deadlineTime}
                    onChange={e => setDeadlineTime(e.target.value)}
                    disabled={!deadlineDate}
                    className="w-full rounded-lg border border-stone-200 px-3 py-2 text-base text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 disabled:opacity-40 sm:w-32 sm:text-sm"
                  />
                </div>
              </div>

              {/* Estimated time */}
              <div>
                <FieldLabel>Estimated time (optional)</FieldLabel>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="number" min="0" max="2"
                      value={estHours}
                      onChange={e => setEstHours(e.target.value)}
                      className="w-16 rounded-lg border border-stone-200 px-3 py-2 text-base text-center text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
                    />
                    <span className="text-xs text-stone-400">hr</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="number" min="0" max="59"
                      value={estMinutes}
                      onChange={e => setEstMinutes(e.target.value)}
                      className="w-16 rounded-lg border border-stone-200 px-3 py-2 text-base text-center text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
                    />
                    <span className="text-xs text-stone-400">min</span>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-stone-400">Keep tasks at 2 hours or less. Break bigger work into smaller actions.</p>
              </div>

              {/* Collaborators */}
              {filteredContacts.length > 0 && (
                <div>
                  <FieldLabel>Collaborators (optional)</FieldLabel>
                  {selectedContacts.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {selectedContacts.map(contact => (
                        <span
                          key={contact.id}
                          className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 py-0.5 pl-2 pr-1 text-xs text-orange-800"
                        >
                          {contact.handle ?? contact.full_name}
                          <button
                            type="button"
                            onClick={() => toggleCollaborator(contact.id)}
                            className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-orange-500 transition-colors hover:bg-orange-200"
                            aria-label={`Remove ${contact.full_name}`}
                          >
                            <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div ref={collaboratorPickerRef} className="relative">
                    <input
                      type="text"
                      value={collaboratorQuery}
                      onChange={e => {
                        setCollaboratorQuery(e.target.value);
                        setCollaboratorPickerOpen(true);
                      }}
                      onFocus={() => setCollaboratorPickerOpen(true)}
                      placeholder="Search collaborators by name, handle, or org"
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 pr-16 text-base text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
                    />
                    {collaboratorIds.length > 0 && (
                      <button
                        type="button"
                        onClick={clearCollaborators}
                        className="absolute px-2 py-1 text-xs transition-colors -translate-y-1/2 rounded-md right-2 top-1/2 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                      >
                        Clear
                      </button>
                    )}

                    {collaboratorPickerOpen && (
                      <div className="absolute left-0 right-0 z-10 py-1 mt-2 overflow-y-auto bg-white border rounded-lg shadow-lg max-h-56 border-stone-200">
                        {searchableContacts.length > 0 ? (
                          searchableContacts.map((contact: ApiContact) => (
                            <CollaboratorOption
                              key={contact.id}
                              contact={contact}
                              selected={collaboratorIds.includes(contact.id)}
                              onToggle={toggleCollaborator}
                            />
                          ))
                        ) : (
                          <p className="px-3 py-2 text-sm text-stone-400">
                            No matching collaborators.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeContext && filteredContacts.length === 0 && (
                <p className="-mt-2 text-xs text-stone-300">No contacts in this context.</p>
              )}

            </form>

            {/* Footer */}
            <div className="flex flex-col flex-shrink-0 gap-3 px-4 py-4 border-t border-stone-100 sm:px-6">
              {error && <p className="text-xs text-red-500">{error}</p>}
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-sm transition-colors text-stone-500 hover:text-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="new-task-form"
                  onClick={handleSubmit}
                  disabled={mutation.isPending}
                  className="flex items-center gap-2 rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#C2400A] disabled:opacity-50"
                >
                  {mutation.isPending ? 'Creating…' : 'Create task'}
                  {!mutation.isPending && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

import { AnimatePresence, motion } from 'framer-motion';
import { createTask, getProjects } from '@/api/tasks.api';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { JobContextSetting } from '@/types';
import { cn } from '@/lib/utils';
import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';

// ─── Types ────────────────────────────────────────────────────────────────────

type JobContext = string;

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
      className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
    />
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface NewTaskPanelProps {
  open: boolean;
  onClose: () => void;
}

export function NewTaskPanel({ open, onClose }: NewTaskPanelProps) {
  const queryClient = useQueryClient();

  // ── Form state ──────────────────────────────────────────────────────────────
  const [title, setTitle]               = useState('');
  const [jobContext, setJobContext]      = useState<JobContext | ''>('');
  const [projectId, setProjectId]       = useState<number | null>(null);
  const [priority, setPriority]         = useState(3);
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [estHours, setEstHours]         = useState('');
  const [estMinutes, setEstMinutes]     = useState('');
  const [collaboratorIds, setCollaboratorIds] = useState<number[]>([]);
  const [error, setError]               = useState('');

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

  // Contacts filtered to active context
  const filteredContacts = useMemo(() =>
    activeContext
      ? allContacts.filter((c: any) => c.context?.slug === activeContext)
      : [],
    [allContacts, activeContext],
  );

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
      setDeadlineDate(''); setDeadlineTime(''); setEstHours(''); setEstMinutes('');
      setCollaboratorIds([]); setError('');
    }, 300);
  }

  function toggleCollaborator(id: number) {
    setCollaboratorIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setError('Title is required.'); return; }
    if (!jobContext)    { setError('Select a job context.'); return; }
    setError('');

    const estimatedMinutes = (parseInt(estHours || '0') * 60) + parseInt(estMinutes || '0');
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
            className="fixed right-0 top-0 bottom-0 z-50 w-[420px] bg-white shadow-xl flex flex-col"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-stone-100 flex-shrink-0">
              <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                New Task
              </p>
              <button
                onClick={handleClose}
                className="p-1 -mr-1 text-stone-400 hover:text-stone-700 transition-colors"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

              {/* Title */}
              <div>
                <FieldLabel>Title *</FieldLabel>
                <TextInput
                  value={title}
                  onChange={setTitle}
                  placeholder="Start with a verb — Review, Submit, Call…"
                  autoFocus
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
                  <p className="text-xs text-stone-400 italic">No contexts configured. Add one in admin.</p>
                ) : (
                  <div className="flex gap-2 flex-wrap">
                    {(jobContextOptions as JobContextSetting[]).map(ctx => (
                      <button
                        key={ctx.slug}
                        type="button"
                        onClick={() => {
                          setJobContext(ctx.slug);
                          setProjectId(null);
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
                <select
                  value={projectId ?? ''}
                  onChange={e => {
                    const val = e.target.value;
                    setProjectId(val ? Number(val) : null);
                    setCollaboratorIds([]);
                  }}
                  className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors bg-white"
                >
                  <option value="">No project</option>
                  {filteredProjects.map(p => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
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
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={e => setDeadlineDate(e.target.value)}
                    className="flex-1 border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                  />
                  <input
                    type="time"
                    value={deadlineTime}
                    onChange={e => setDeadlineTime(e.target.value)}
                    disabled={!deadlineDate}
                    className="w-32 border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors disabled:opacity-40"
                  />
                </div>
              </div>

              {/* Estimated time */}
              <div>
                <FieldLabel>Estimated time (optional)</FieldLabel>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="number" min="0" max="99"
                      value={estHours}
                      onChange={e => setEstHours(e.target.value)}
                      placeholder="0"
                      className="w-16 border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 text-center focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                    />
                    <span className="text-xs text-stone-400">hr</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="number" min="0" max="59"
                      value={estMinutes}
                      onChange={e => setEstMinutes(e.target.value)}
                      placeholder="0"
                      className="w-16 border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 text-center focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                    />
                    <span className="text-xs text-stone-400">min</span>
                  </div>
                </div>
              </div>

              {/* Collaborators */}
              {filteredContacts.length > 0 && (
                <div>
                  <FieldLabel>Collaborators (optional)</FieldLabel>
                  <div className="space-y-1 max-h-44 overflow-y-auto border border-stone-200 rounded-lg p-2">
                    {filteredContacts.map((c: any) => {
                      const selected = collaboratorIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={cn(
                            'flex items-center gap-3 px-2 py-1.5 rounded-md cursor-pointer transition-colors',
                            selected ? 'bg-orange-50' : 'hover:bg-stone-50',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleCollaborator(c.id)}
                            className="accent-[#EA580C]"
                          />
                          <span className="text-sm text-stone-800">{c.full_name}</span>
                          {c.organisation && (
                            <span className="text-xs text-stone-400 ml-auto">{c.organisation.name}</span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeContext && filteredContacts.length === 0 && (
                <p className="text-xs text-stone-300 -mt-2">No contacts in this context.</p>
              )}

            </form>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-stone-100 flex-shrink-0 flex items-center justify-between gap-3">
              {error && <p className="text-xs text-red-500 flex-1">{error}</p>}
              {!error && <div className="flex-1" />}
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm text-stone-500 hover:text-stone-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="new-task-form"
                onClick={handleSubmit}
                disabled={mutation.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-[#EA580C] hover:bg-[#C2400A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {mutation.isPending ? 'Creating…' : 'Create task'}
                {!mutation.isPending && (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                  </svg>
                )}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

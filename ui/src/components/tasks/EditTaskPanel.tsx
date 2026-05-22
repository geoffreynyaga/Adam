import type { Task, TaskStatus } from '@/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DeferPopover } from '@/components/tasks/DeferPopover';
import { applyWikilinks } from '@/components/WikiLink';
import { Markdown } from '@/components/ui/Markdown';
import { ProjectDrawer } from '@/components/tasks/ProjectDrawer';
import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';
import { cn } from '@/lib/utils';
import { getPeopleList } from '@/api/people.api';
import {
  type ApiProject,
  bringBackNow,
  clearBossOfDay,
  createSubTask,
  deferUntil,
  deleteTask,
  getProjects,
  getTasks,
  promoteToBossOfDay,
  setSubtaskOrder,
  updateTask,
} from '@/api/tasks.api';

// ─── Sub-components ───────────────────────────────────────────────────────────

function FieldLabel({ children }: { children: string }) {
  return (
    <p
      className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5"
      style={{ fontFamily: 'Geist, ui-sans-serif' }}
    >
      {children}
    </p>
  );
}

interface ApiContact {
  id: string;
  full_name: string;
  handle: string | null;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
}

// ─── Collaborator search + chips ─────────────────────────────────────────────

interface CollaboratorPickerProps {
  contacts: ApiContact[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

function CollaboratorPicker({ contacts, selectedIds, onChange }: CollaboratorPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedContacts = contacts.filter((c) => selectedIds.includes(c.id));
  const unselected = contacts.filter((c) => !selectedIds.includes(c.id));

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unselected.slice(0, 8);
    return unselected
      .filter(
        (c) => c.full_name.toLowerCase().includes(q) || (c.handle ?? '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query, unselected]);

  function add(c: ApiContact) {
    onChange([...selectedIds, c.id]);
    setQuery('');
  }

  function remove(id: string) {
    onChange(selectedIds.filter((x) => x !== id));
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      {/* Selected chips */}
      {selectedContacts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {selectedContacts.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 bg-orange-50 border border-orange-200 rounded-full text-xs text-orange-800"
            >
              @{c.handle ?? c.full_name}
              <button
                type="button"
                onClick={() => remove(c.id)}
                className="flex items-center justify-center w-3.5 h-3.5 rounded-full hover:bg-orange-200 transition-colors text-orange-500"
                aria-label={`Remove ${c.full_name}`}
              >
                <svg
                  width="8"
                  height="8"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input */}
      <div className="relative">
        <svg
          className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-300 pointer-events-none"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={
            selectedContacts.length === 0 ? 'Search by name or @handle…' : 'Add another…'
          }
          className="w-full border border-stone-200 rounded-lg pl-8 pr-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
        />
      </div>

      {/* Dropdown */}
      {open && suggestions.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full bg-white border border-stone-200 rounded-lg shadow-md overflow-hidden">
          {suggestions.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  add(c);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 text-sm hover:bg-stone-50 transition-colors text-left"
              >
                <span className="font-medium text-stone-800">{c.full_name}</span>
                <span className="text-xs text-stone-400">
                  {c.handle ? `@${c.handle}` : (c.context?.name ?? '')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && query.trim() !== '' && suggestions.length === 0 && (
        <div className="absolute z-10 mt-1 w-full bg-white border border-stone-200 rounded-lg shadow-md px-3 py-2 text-xs text-stone-400">
          No matches found.
        </div>
      )}
    </div>
  );
}

// ─── Subtask editor ───────────────────────────────────────────────────────────

interface SubtaskEditorProps {
  parentId: string;
  subtasks: Task['subtasks'];
}

function SubtaskEditor({ parentId, subtasks }: SubtaskEditorProps) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const sorted = useMemo(() => [...(subtasks ?? [])].sort((a, b) => a.order - b.order), [subtasks]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['tasks'] });

  const createMutation = useMutation({
    mutationFn: (title: string) => createSubTask(parentId, { title, order: sorted.length }),
    onSuccess: () => {
      setDraft('');
      invalidate();
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: 'active' | 'completed' }) =>
      updateTask(id, { status: nextStatus }),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: invalidate,
  });

  const reorderMutation = useMutation({
    mutationFn: ({ id, order }: { id: string; order: number }) => setSubtaskOrder(id, order),
    onSuccess: invalidate,
  });

  function swap(indexA: number, indexB: number) {
    if (reorderMutation.isPending) return;
    if (indexA < 0 || indexB < 0 || indexA >= sorted.length || indexB >= sorted.length) return;
    const a = sorted[indexA];
    const b = sorted[indexB];
    // Use array index as the canonical order so duplicates do not drift.
    reorderMutation.mutate({ id: a.id, order: indexB });
    reorderMutation.mutate({ id: b.id, order: indexA });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    if (!t || createMutation.isPending) return;
    createMutation.mutate(t);
  }

  return (
    <div className="space-y-2">
      <ul className="flex flex-col gap-1.5">
        {sorted.map((st, idx) => {
          const done = st.status === 'completed';
          return (
            <li
              key={st.id}
              className="flex items-center gap-2 rounded-lg border border-stone-200 px-2.5 py-1.5"
            >
              <button
                type="button"
                onClick={() =>
                  toggleMutation.mutate({ id: st.id, nextStatus: done ? 'active' : 'completed' })
                }
                disabled={toggleMutation.isPending}
                aria-checked={done}
                role="checkbox"
                className={cn(
                  'flex h-4 w-4 flex-none items-center justify-center rounded border transition-colors',
                  done
                    ? 'border-ink bg-ink text-white'
                    : 'border-stone-300 bg-white hover:border-ink/60',
                )}
              >
                {done && <span className="text-[10px] leading-none">✓</span>}
              </button>
              <span
                className={cn(
                  'flex-1 text-sm leading-snug',
                  done ? 'text-stone-400 line-through' : 'text-stone-800',
                )}
              >
                {st.title}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => swap(idx, idx - 1)}
                  disabled={idx === 0 || reorderMutation.isPending}
                  aria-label="Move up"
                  className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => swap(idx, idx + 1)}
                  disabled={idx === sorted.length - 1 || reorderMutation.isPending}
                  aria-label="Move down"
                  className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(st.id)}
                  disabled={deleteMutation.isPending}
                  aria-label="Delete subtask"
                  className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  ×
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a subtask…"
          className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
        />
        <button
          type="submit"
          disabled={!draft.trim() || createMutation.isPending}
          className="px-3 py-2 rounded-lg bg-stone-100 text-sm font-medium text-stone-700 hover:bg-stone-200 disabled:opacity-50"
        >
          {createMutation.isPending ? 'Adding…' : 'Add'}
        </button>
      </form>
    </div>
  );
}

// ─── High-stakes cap modal ────────────────────────────────────────────────────

interface HighStakesCapModalProps {
  open: boolean;
  excludeTaskId: string | null;
  onClose: () => void;
  onResolved: () => void;
}

function HighStakesCapModal({ open, excludeTaskId, onClose, onResolved }: HighStakesCapModalProps) {
  const queryClient = useQueryClient();
  const { data: allTasks = [], isLoading } = useQuery({
    queryKey: ['tasks', 'high-stakes-cap'],
    queryFn: () => getTasks(),
    enabled: open,
  });

  const flagged = useMemo(
    () =>
      (allTasks as Task[]).filter(
        (t) => t.isHighStakes && t.status !== 'completed' && t.id !== excludeTaskId,
      ),
    [allTasks, excludeTaskId],
  );

  const unflagMutation = useMutation({
    mutationFn: (id: string) => updateTask(id, { is_high_stakes: false, stakes_reason: '' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onResolved();
    },
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-white shadow-xl"
      >
        <div className="border-b border-stone-100 px-5 py-4">
          <h3 className="text-base font-semibold text-stone-900">Three high-stakes already</h3>
          <p className="mt-1 text-sm text-stone-500">
            High-stakes caps at three. Unflag one below to free a slot, then re-toggle this task.
          </p>
        </div>
        <div className="max-h-72 overflow-y-auto px-5 py-3">
          {isLoading && <p className="text-sm text-stone-400">Loading…</p>}
          {!isLoading && flagged.length === 0 && (
            <p className="text-sm text-stone-400">
              No other flagged tasks found. Try saving again.
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {flagged.map((t) => (
              <li
                key={t.id}
                className="flex items-start gap-3 rounded-lg border border-stone-200 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-800">{t.title}</p>
                  {t.stakesReason && (
                    <p className="mt-0.5 text-xs text-stone-500 line-clamp-2">{t.stakesReason}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => unflagMutation.mutate(t.id)}
                  disabled={unflagMutation.isPending}
                  className="flex-none rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:border-stone-300 hover:bg-stone-50 disabled:opacity-50"
                >
                  {unflagMutation.isPending ? 'Unflagging…' : 'Unflag'}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex justify-end gap-2 border-t border-stone-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-sm text-stone-500 hover:text-stone-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface EditTaskPanelProps {
  task: Task | null;
  onClose: () => void;
  onTaskChanged?: (task: Task) => void;
}

export function EditTaskPanel({ task, onClose, onTaskChanged }: EditTaskPanelProps) {
  const queryClient = useQueryClient();
  const open = task !== null;

  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<TaskStatus>('active');
  const [collaboratorIds, setCollaboratorIds] = useState<string[]>([]);
  const [isHighStakes, setIsHighStakes] = useState(false);
  const [stakesReason, setStakesReason] = useState('');
  const [error, setError] = useState('');
  const [deferOpen, setDeferOpen] = useState(false);
  const [capModalOpen, setCapModalOpen] = useState(false);
  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [projectQuery, setProjectQuery] = useState('');

  // Seed form whenever the task changes
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setStatus(task.status);
      setCollaboratorIds((task.collaborators ?? []).map((c) => c.id));
      setIsHighStakes(!!task.isHighStakes);
      setStakesReason(task.stakesReason ?? '');
      setError('');
      setProjectPickerOpen(false);
      setProjectQuery('');
    }
  }, [task?.id]);

  const { data: allContacts = [] } = useQuery({
    queryKey: ['people'],
    queryFn: getPeopleList,
    enabled: open,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: getProjects,
    enabled: open && !task?.project,
  });

  // Check if a different task is already boss-of-day (warn before promoting)
  const existingBoss = useMemo(() => {
    const cached = queryClient.getQueryData<Task[]>(['tasks']) ?? [];
    return cached.find((t) => t.isBossOfDay && t.id !== task?.id) ?? null;
  }, [queryClient, task?.id]);

  // Scope contacts to the task's job context
  const filteredContacts = useMemo(
    () =>
      task?.jobContext
        ? (allContacts as any[]).filter((c) => c.context?.slug === task.jobContext)
        : (allContacts as any[]),
    [allContacts, task?.jobContext],
  );

  const filteredProjects = useMemo(() => {
    const scoped = task?.jobContext
      ? (projects as ApiProject[]).filter((project) => project.context?.slug === task.jobContext)
      : (projects as ApiProject[]);
    const query = projectQuery.trim().toLowerCase();
    if (!query) return scoped;
    return scoped.filter((project) => project.title.toLowerCase().includes(query));
  }, [projectQuery, projects, task?.jobContext]);

  const mutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateTask>[1]) => updateTask(task!.id, payload),
    onSuccess: (updatedTask) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onTaskChanged?.(updatedTask);
      onClose();
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Could not save changes. Try again.';
      // Backend rejects the 4th active high-stakes flag with this exact message.
      // Surface the cap-resolution modal so the user can free a slot in place.
      if (message.includes('Max 3 active high-stakes')) {
        setCapModalOpen(true);
        setError('');
      } else {
        setError(message);
      }
    },
  });

  const deferMutation = useMutation({
    mutationFn: (iso: string) => deferUntil(task!.id, iso),
    onSuccess: () => {
      setDeferOpen(false);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not defer. Try again.');
    },
  });

  const bringBackMutation = useMutation({
    mutationFn: () => bringBackNow(task!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not clear defer. Try again.');
    },
  });

  const bossMutation = useMutation({
    mutationFn: (promote: boolean) =>
      promote ? promoteToBossOfDay(task!.id) : clearBossOfDay(task!.id),
    onSuccess: (updatedTask) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onTaskChanged?.(updatedTask);
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not update boss status.');
    },
  });

  const linkProjectMutation = useMutation({
    mutationFn: (project: ApiProject) => updateTask(task!.id, { project_id: project.id }),
    onSuccess: (updatedTask) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onTaskChanged?.(updatedTask);
      setProjectPickerOpen(false);
      setProjectQuery('');
      setError('');
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not attach project.');
    },
  });

  const deferredUntil = task?.deferredUntil ? new Date(task.deferredUntil) : null;
  const isCurrentlyDeferred = deferredUntil && deferredUntil > new Date();

  function handleStatusToggle(s: 'completed' | 'snoozed') {
    setStatus((prev) => (prev === s ? 'active' : s));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    setError('');
    if (isHighStakes && !stakesReason.trim()) {
      setError('High-stakes tasks need a reason. What breaks if this slips?');
      return;
    }
    mutation.mutate({
      title: title.trim(),
      status,
      collaborator_ids: collaboratorIds,
      is_high_stakes: isHighStakes,
      stakes_reason: isHighStakes ? stakesReason.trim() : '',
    });
  }

  const footer = (
    <div className="flex items-center gap-3 w-full">
      {error && <p className="text-xs text-red-500 flex-1">{error}</p>}
      {!error && <div className="flex-1" />}
      <button
        type="button"
        onClick={onClose}
        className="px-4 py-2 text-sm text-stone-500 hover:text-stone-800 transition-colors"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleSubmit}
        disabled={mutation.isPending}
        className="flex items-center gap-2 px-4 py-2 bg-[#EA580C] hover:bg-[#C2400A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      >
        {mutation.isPending ? 'Saving...' : 'Save changes'}
      </button>
    </div>
  );

  return (
    <ResponsiveOverlayPanel
      open={open}
      onClose={onClose}
      title="Edit Task"
      description={task?.project ? `└ ${task.project.title}` : undefined}
      footer={footer}
    >
      <div className="space-y-5">
        {/* Title */}
        <div>
          <FieldLabel>Title *</FieldLabel>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
          />
        </div>

        {/* Project */}
        <div>
          <FieldLabel>Project</FieldLabel>
          {task?.project ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2">
              <span className="min-w-0 truncate text-sm font-medium text-stone-700">
                {task.project.title}
              </span>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border border-dashed border-stone-200 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-stone-500">No project linked.</span>
                <div className="flex flex-none items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProjectPickerOpen((open) => !open)}
                    disabled={linkProjectMutation.isPending}
                    className="rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50 disabled:opacity-50"
                  >
                    Select project
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectDrawerOpen(true)}
                    disabled={linkProjectMutation.isPending}
                    className="rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50 disabled:opacity-50"
                  >
                    {linkProjectMutation.isPending ? 'Attaching...' : 'Create'}
                  </button>
                </div>
              </div>

              {projectPickerOpen && (
                <div className="space-y-2 border-t border-stone-100 pt-2">
                  <input
                    type="text"
                    value={projectQuery}
                    onChange={(e) => setProjectQuery(e.target.value)}
                    placeholder="Search projects"
                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
                  />
                  <div className="max-h-44 overflow-y-auto">
                    {filteredProjects.length > 0 ? (
                      filteredProjects.map((project) => (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => linkProjectMutation.mutate(project)}
                          disabled={linkProjectMutation.isPending}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
                        >
                          <span className="min-w-0 flex-1 truncate">{project.title}</span>
                          {project.context?.name && (
                            <span className="flex-none text-[10px] text-stone-400">
                              {project.context.name}
                            </span>
                          )}
                        </button>
                      ))
                    ) : (
                      <p className="px-3 py-2 text-sm text-stone-400">No matching projects.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Status */}
        <div>
          <FieldLabel>Status</FieldLabel>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleStatusToggle('completed')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors',
                status === 'completed'
                  ? 'bg-green-600 border-green-600 text-white'
                  : 'bg-white border-stone-200 text-stone-600 hover:border-green-300 hover:text-green-700',
              )}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Done
            </button>

            <button
              type="button"
              onClick={() => handleStatusToggle('snoozed')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors',
                status === 'snoozed'
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-white border-stone-200 text-stone-600 hover:border-amber-300 hover:text-amber-700',
              )}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M17.657 18.657A8 8 0 0 1 6.343 7.343" />
                <path d="M3.868 3.868A8 8 0 0 0 12 20a8 8 0 0 0 7.071-4.272" />
                <line x1="12" y1="12" x2="12" y2="8" />
                <line x1="12" y1="12" x2="15" y2="12" />
              </svg>
              Snooze
            </button>
          </div>
          {status === 'active' && (
            <p className="mt-1.5 text-[11px] text-stone-400">
              Currently active — tap a button to change.
            </p>
          )}
        </div>

        {/* High-stakes */}
        <div>
          <FieldLabel>High-stakes</FieldLabel>
          <div
            className={cn(
              'space-y-2',
              isHighStakes && 'md:grid md:grid-cols-2 md:gap-2 md:space-y-0',
            )}
          >
            <button
              type="button"
              onClick={() => setIsHighStakes((v) => !v)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                isHighStakes
                  ? 'border-rose-200 bg-rose-50/70 text-rose-800'
                  : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300',
              )}
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              <span className="flex-1 leading-snug">
                {isHighStakes
                  ? 'Flagged. Pinned when due in ≤ 2 days.'
                  : 'Flag if slipping has real downside.'}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-5 w-9 flex-none items-center rounded-full p-0.5 transition-colors',
                  isHighStakes ? 'bg-rose-600' : 'bg-stone-300',
                )}
              >
                <span
                  className={cn(
                    'h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                    isHighStakes ? 'translate-x-4' : 'translate-x-0',
                  )}
                />
              </span>
            </button>
            {isHighStakes && (
              <input
                type="text"
                value={stakesReason}
                onChange={(e) => setStakesReason(e.target.value)}
                maxLength={200}
                placeholder="What breaks if this slips?"
                className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-300 transition-colors"
                style={{ fontFamily: 'Inter, ui-sans-serif' }}
              />
            )}
          </div>
        </div>

        {/* Boss of Day */}
        <div>
          <FieldLabel>Boss of Day</FieldLabel>
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={bossMutation.isPending}
              onClick={() => bossMutation.mutate(!task?.isBossOfDay)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors disabled:opacity-50',
                task?.isBossOfDay
                  ? 'border-orange-200 bg-orange-50/70 text-orange-800'
                  : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300',
              )}
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              <span className="flex-1 leading-snug">
                {bossMutation.isPending
                  ? 'Updating...'
                  : task?.isBossOfDay
                    ? 'Boss of Day — tap to clear.'
                    : 'Set as Boss of Day.'}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-5 w-9 flex-none items-center rounded-full p-0.5 transition-colors',
                  task?.isBossOfDay ? 'bg-orange-500' : 'bg-stone-300',
                )}
              >
                <span
                  className={cn(
                    'h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                    task?.isBossOfDay ? 'translate-x-4' : 'translate-x-0',
                  )}
                />
              </span>
            </button>
            {!task?.isBossOfDay && existingBoss && (
              <p className="text-[11px] text-amber-600">
                "{existingBoss.title.slice(0, 40)}" is already boss today. Promoting this will
                replace it.
              </p>
            )}
          </div>
        </div>

        {/* Defer */}
        <div>
          <FieldLabel>Defer</FieldLabel>
          {isCurrentlyDeferred ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2">
              <span className="text-sm text-stone-700">
                Hidden until{' '}
                {deferredUntil!.toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
              <button
                type="button"
                onClick={() => bringBackMutation.mutate()}
                disabled={bringBackMutation.isPending}
                className="text-xs font-medium text-[#EA580C] hover:text-[#C2400A] disabled:opacity-50"
              >
                {bringBackMutation.isPending ? 'Clearing…' : 'Bring back now'}
              </button>
            </div>
          ) : (
            <div className="relative inline-block">
              <button
                type="button"
                onClick={() => setDeferOpen((o) => !o)}
                disabled={deferMutation.isPending}
                className="px-3 py-2 rounded-lg border border-stone-200 text-sm text-stone-600 hover:border-stone-300 disabled:opacity-50"
              >
                {deferMutation.isPending ? 'Deferring…' : 'Defer to…'}
              </button>
              <DeferPopover
                open={deferOpen}
                busy={deferMutation.isPending}
                onPick={(iso) => deferMutation.mutate(iso)}
                onClose={() => setDeferOpen(false)}
                className="absolute left-0 top-full mt-2"
              />
            </div>
          )}
        </div>

        {/* Subtasks */}
        {task && (
          <div>
            <FieldLabel>Subtasks</FieldLabel>
            <SubtaskEditor parentId={task.id} subtasks={task.subtasks} />
          </div>
        )}

        {/* Collaborators */}
        <div>
          <FieldLabel>Collaborators</FieldLabel>
          <CollaboratorPicker
            contacts={filteredContacts as ApiContact[]}
            selectedIds={collaboratorIds}
            onChange={setCollaboratorIds}
          />
        </div>

        {task?.aiDescription && (
          <div>
            <FieldLabel>AI Description</FieldLabel>
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-3">
              <Markdown
                enableWikiLinks
                className="prose prose-stone prose-sm max-w-none prose-p:my-2 prose-headings:mb-2 prose-headings:mt-4 first:prose-headings:mt-0 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-code:text-[0.9em] [&_a[href^='#wiki:']]:font-medium [&_a[href^='#wiki:']]:text-orange-600 [&_a[href^='#wiki:']]:transition-colors hover:[&_a[href^='#wiki:']]:text-orange-800 hover:[&_a[href^='#wiki:']]:underline"
              >
                {applyWikilinks(task.aiDescription)}
              </Markdown>
            </div>
          </div>
        )}
      </div>

      <HighStakesCapModal
        open={capModalOpen}
        excludeTaskId={task?.id ?? null}
        onClose={() => setCapModalOpen(false)}
        onResolved={() => {
          setCapModalOpen(false);
          // Re-attempt the save now that a slot is free.
          mutation.mutate({
            title: title.trim(),
            status,
            collaborator_ids: collaboratorIds,
            is_high_stakes: isHighStakes,
            stakes_reason: isHighStakes ? stakesReason.trim() : '',
          });
        }}
      />
      <ProjectDrawer
        open={projectDrawerOpen}
        onClose={() => setProjectDrawerOpen(false)}
        initialTitle={title.trim()}
        initialContextSlug={task?.jobContext ?? ''}
        submitLabel="Create and attach"
        onCreated={async (project) => {
          await linkProjectMutation.mutateAsync(project);
        }}
      />
    </ResponsiveOverlayPanel>
  );
}

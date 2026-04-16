import { AnimatePresence, motion } from 'framer-motion';
import type { Task, TaskStatus } from '@/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import ReactMarkdown from 'react-markdown';
import { WikiLinkAnchor, applyWikilinks } from '@/components/WikiLink';
import { cn } from '@/lib/utils';
import { getPeopleList } from '@/api/people.api';
import remarkGfm from 'remark-gfm';
import { updateTask } from '@/api/tasks.api';

// ─── Sub-components ───────────────────────────────────────────────────────────

function FieldLabel({ children }: { children: string }) {
  return (
    <p
      className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5"
      style={{ fontFamily: 'Syne, ui-sans-serif' }}
    >
      {children}
    </p>
  );
}

interface ApiContact {
  id: number;
  full_name: string;
  handle: string | null;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
}

// ─── Collaborator search + chips ─────────────────────────────────────────────

interface CollaboratorPickerProps {
  contacts: ApiContact[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}

function CollaboratorPicker({ contacts, selectedIds, onChange }: CollaboratorPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedContacts = contacts.filter(c => selectedIds.includes(c.id));
  const unselected = contacts.filter(c => !selectedIds.includes(c.id));

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unselected.slice(0, 8);
    return unselected.filter(
      c =>
        c.full_name.toLowerCase().includes(q) ||
        (c.handle ?? '').toLowerCase().includes(q),
    ).slice(0, 8);
  }, [query, unselected]);

  function add(c: ApiContact) {
    onChange([...selectedIds, c.id]);
    setQuery('');
  }

  function remove(id: number) {
    onChange(selectedIds.filter(x => x !== id));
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
          {selectedContacts.map(c => (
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
                <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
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
          width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder={selectedContacts.length === 0 ? 'Search by name or @handle…' : 'Add another…'}
          className="w-full border border-stone-200 rounded-lg pl-8 pr-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
        />
      </div>

      {/* Dropdown */}
      {open && suggestions.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full bg-white border border-stone-200 rounded-lg shadow-md overflow-hidden">
          {suggestions.map(c => (
            <li key={c.id}>
              <button
                type="button"
                onPointerDown={e => { e.preventDefault(); add(c); setOpen(false); }}
                className="w-full flex items-center justify-between px-3 py-2 text-sm hover:bg-stone-50 transition-colors text-left"
              >
                <span className="font-medium text-stone-800">{c.full_name}</span>
                <span className="text-xs text-stone-400">
                  {c.handle ? `@${c.handle}` : c.context?.name ?? ''}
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

// ─── Panel ────────────────────────────────────────────────────────────────────

interface EditTaskPanelProps {
  task: Task | null;
  onClose: () => void;
}

export function EditTaskPanel({ task, onClose }: EditTaskPanelProps) {
  const queryClient = useQueryClient();
  const open = task !== null;

  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<TaskStatus>('active');
  const [collaboratorIds, setCollaboratorIds] = useState<number[]>([]);
  const [error, setError] = useState('');

  // Seed form whenever the task changes
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setStatus(task.status);
      setCollaboratorIds((task.collaborators ?? []).map(c => c.id));
      setError('');
    }
  }, [task?.id]);

  const { data: allContacts = [] } = useQuery({
    queryKey: ['people'],
    queryFn: getPeopleList,
    enabled: open,
  });

  // Scope contacts to the task's job context
  const filteredContacts = useMemo(
    () =>
      task?.jobContext
        ? (allContacts as any[]).filter(c => c.context?.slug === task.jobContext)
        : (allContacts as any[]),
    [allContacts, task?.jobContext],
  );

  const mutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateTask>[1]) =>
      updateTask(task!.id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not save changes. Try again.');
    },
  });

  function handleStatusToggle(s: 'completed' | 'snoozed') {
    setStatus(prev => (prev === s ? 'active' : s));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setError('Title is required.'); return; }
    setError('');
    mutation.mutate({
      title: title.trim(),
      status,
      collaborator_ids: collaboratorIds,
    });
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-40 bg-black/20"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            className="fixed right-0 top-0 bottom-0 z-50 w-[420px] bg-white shadow-xl flex flex-col"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-stone-100 flex-shrink-0">
              <div>
                <p
                  className="text-sm font-bold text-stone-900"
                  style={{ fontFamily: 'Syne, ui-sans-serif' }}
                >
                  Edit Task
                </p>
                {task?.project && (
                  <p className="text-xs text-stone-400 mt-0.5">└ {task.project.title}</p>
                )}
              </div>
              <button
                onClick={onClose}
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
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  autoFocus
                  className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                />
              </div>

              {/* Status */}
              <div>
                <FieldLabel>Status</FieldLabel>
                <div className="flex gap-2">
                  {/* Mark done */}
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
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Done
                  </button>

                  {/* Snooze */}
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
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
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
                    <div className="prose prose-stone prose-sm max-w-none prose-p:my-2 prose-headings:mb-2 prose-headings:mt-4 first:prose-headings:mt-0 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-code:text-[0.9em]">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{ a: WikiLinkAnchor }}
                      >
                        {applyWikilinks(task.aiDescription)}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              )}

            </form>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-stone-100 flex-shrink-0 flex items-center justify-between gap-3">
              {error && <p className="text-xs text-red-500 flex-1">{error}</p>}
              {!error && <div className="flex-1" />}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm text-stone-500 hover:text-stone-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={mutation.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-[#EA580C] hover:bg-[#C2400A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {mutation.isPending ? 'Saving…' : 'Save changes'}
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

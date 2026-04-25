import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { JobContextSetting } from '@/types';
import { cn } from '@/lib/utils';
import { createPerson } from '@/api/people.api';
import { getJobContexts } from '@/api/contexts.api';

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
      className="w-full px-3 py-2 text-sm transition-colors border rounded-lg border-stone-200 text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300"
    />
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface NewPersonPanelProps {
  open: boolean;
  onClose: () => void;
}

export function NewPersonPanel({ open, onClose }: NewPersonPanelProps) {
  const queryClient = useQueryClient();

  const [fullName, setFullName]       = useState('');
  const [description, setDescription] = useState('');
  const [contextSlug, setContextSlug] = useState('');
  const [error, setError]             = useState('');

  const { data: jobContextOptions = [], isLoading: contextsLoading } = useQuery<JobContextSetting[]>({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: open,
  });

  // Default to first context once loaded
  useEffect(() => {
    if (!contextsLoading && jobContextOptions.length > 0 && contextSlug === '') {
      setContextSlug(jobContextOptions[0].slug);
    }
  }, [contextsLoading, jobContextOptions]);

  const mutation = useMutation({
    mutationFn: createPerson,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['people'] });
      handleClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not create person. Try again.');
    },
  });

  function handleClose() {
    onClose();
    setTimeout(() => {
      setFullName('');
      setDescription('');
      setContextSlug(jobContextOptions[0]?.slug ?? '');
      setError('');
    }, 300);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) { setError('Full name is required.'); return; }
    setError('');
    mutation.mutate({
      full_name: fullName.trim(),
      description: description.trim() || undefined,
      context_slug: contextSlug || null,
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
            onClick={handleClose}
          />

          {/* Panel */}
          <motion.div
            className="fixed right-0 top-0 bottom-0 z-50 w-[400px] bg-white shadow-xl flex flex-col"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between flex-shrink-0 px-6 py-5 border-b border-stone-100">
              <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                New Person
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
            <form onSubmit={handleSubmit} className="flex-1 px-6 py-5 space-y-5 overflow-y-auto">

              {/* Full name */}
              <div>
                <FieldLabel>Full name *</FieldLabel>
                <TextInput
                  value={fullName}
                  onChange={setFullName}
                  placeholder="e.g. Jane Smith"
                  autoFocus
                />
              </div>

              {/* Description */}
              <div>
                <FieldLabel>Description (optional)</FieldLabel>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Who is this person? e.g. cousin, lends money regularly, works at KCB"
                  rows={3}
                  className="w-full px-3 py-2 text-sm transition-colors border rounded-lg border-stone-200 text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 resize-none"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                />
                <p className="mt-1 text-[10px] text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                  Passed to the AI when this person is @mentioned in a capture.
                </p>
              </div>

              {/* Context */}
              <div>
                <FieldLabel>Context (optional)</FieldLabel>
                {contextsLoading ? (
                  <div className="flex gap-2">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="flex-1 h-8 rounded-lg bg-stone-100 animate-pulse" />
                    ))}
                  </div>
                ) : jobContextOptions.length === 0 ? (
                  <p className="text-xs italic text-stone-400">No contexts configured.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {jobContextOptions.map(ctx => (
                      <button
                        key={ctx.slug}
                        type="button"
                        onClick={() => setContextSlug(ctx.slug)}
                        className={cn(
                          'flex-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                          contextSlug === ctx.slug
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

            </form>

            {/* Footer */}
            <div className="flex items-center justify-between flex-shrink-0 gap-3 px-6 py-4 border-t border-stone-100">
              {error && <p className="flex-1 text-xs text-red-500">{error}</p>}
              {!error && <div className="flex-1" />}
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm transition-colors text-stone-500 hover:text-stone-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={mutation.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-[#EA580C] hover:bg-[#C2400A] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {mutation.isPending ? 'Creating…' : 'Add person'}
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

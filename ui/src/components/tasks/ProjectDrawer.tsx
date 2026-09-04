import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createProject, type ApiProject, type CreateProjectPayload } from '@/api/tasks.api';
import { getJobContexts } from '@/api/contexts.api';
import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';
import type { JobContextSetting } from '@/types';
import { cn } from '@/lib/utils';

function FieldLabel({ children }: { children: string }) {
  return (
    <p
      className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-stone-400"
      style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
    >
      {children}
    </p>
  );
}

interface ProjectDrawerProps {
  open: boolean;
  onClose: () => void;
  initialContextSlug?: string;
  initialTitle?: string;
  submitLabel?: string;
  onCreated?: (project: ApiProject) => void | Promise<void>;
}

export function ProjectDrawer({
  open,
  onClose,
  initialContextSlug = '',
  initialTitle = '',
  submitLabel = 'Create project',
  onCreated,
}: ProjectDrawerProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(initialTitle);
  const [contextSlug, setContextSlug] = useState(initialContextSlug);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const { data: jobContextOptions = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setTitle(initialTitle);
    setContextSlug(initialContextSlug);
    setDescription('');
    setError('');
  }, [initialContextSlug, initialTitle, open]);

  const mutation = useMutation({
    mutationFn: async (payload: CreateProjectPayload) => {
      const project = await createProject(payload);
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (onCreated) {
        await onCreated(project);
      }
      return project;
    },
    onSuccess: () => {
      handleClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not create project. Try again.');
    },
  });

  function handleClose() {
    onClose();
    setTimeout(() => {
      setTitle(initialTitle);
      setContextSlug(initialContextSlug);
      setDescription('');
      setError('');
    }, 300);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Project title is required.');
      return;
    }
    if (!contextSlug) {
      setError('Select a context.');
      return;
    }
    setError('');
    mutation.mutate({
      title: cleanTitle,
      context_slug: contextSlug,
      description: description.trim(),
    });
  }

  const footer = (
    <div className="flex w-full items-center gap-3">
      {error && <p className="flex-1 text-xs text-red-500">{error}</p>}
      {!error && <div className="flex-1" />}
      <button
        type="button"
        onClick={handleClose}
        className="px-4 py-2 text-sm text-stone-500 transition-colors hover:text-stone-800"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="project-drawer-form"
        disabled={mutation.isPending}
        className="rounded-lg bg-[#D83A2E] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#B92E24] disabled:opacity-50"
      >
        {mutation.isPending ? 'Creating...' : submitLabel}
      </button>
    </div>
  );

  return (
    <ResponsiveOverlayPanel
      open={open}
      onClose={handleClose}
      title="New Project"
      desktopWidthClassName="sm:max-w-[420px]"
      bodyClassName="p-0"
      footer={footer}
    >
      <form id="project-drawer-form" onSubmit={handleSubmit} className="space-y-5 px-4 py-4 sm:px-6 sm:py-5">
        <div>
          <FieldLabel>Title *</FieldLabel>
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            autoFocus
            placeholder="e.g. Multipass docs cleanup"
            className="w-full rounded-lg border border-stone-200 px-3 py-2 text-base text-stone-900 transition-colors placeholder:text-sm placeholder:text-stone-300 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
          />
        </div>

        <div>
          <FieldLabel>Context *</FieldLabel>
          {contextsLoading ? (
            <div className="flex gap-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-8 flex-1 animate-pulse rounded-lg bg-stone-100" />
              ))}
            </div>
          ) : jobContextOptions.length === 0 ? (
            <p className="text-xs italic text-stone-400">No contexts configured.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {(jobContextOptions as JobContextSetting[]).map(ctx => (
                <button
                  key={ctx.slug}
                  type="button"
                  onClick={() => setContextSlug(ctx.slug)}
                  className={cn(
                    'flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
                    contextSlug === ctx.slug
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-surface text-stone-500 hover:border-stone-300',
                  )}
                >
                  {ctx.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <FieldLabel>Description</FieldLabel>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={4}
            placeholder="What belongs in this body of work?"
            className="w-full resize-none rounded-lg border border-stone-200 px-3 py-2 text-base text-stone-900 transition-colors placeholder:text-sm placeholder:text-stone-300 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200 sm:text-sm"
          />
        </div>
      </form>
    </ResponsiveOverlayPanel>
  );
}

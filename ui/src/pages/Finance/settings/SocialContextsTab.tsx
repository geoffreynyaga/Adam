import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { financeApi } from '@/api/finance.api';
import type { SocialContextOption } from '@/api/finance.api';

import { FieldLabel, GhostButton, PrimaryButton, TextInput } from './_atoms';

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function NewSocialContextForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [slug, setSlug] = useState('');
  const [slugDirty, setSlugDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: Partial<SocialContextOption>) => financeApi.createSocialContext(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'social-contexts'] });
      setLabel('');
      setSlug('');
      setSlugDirty(false);
      onDone();
    },
    onError: (err: Error) => setError(err.message),
  });

  const onLabelChange = (v: string) => {
    setLabel(v);
    if (!slugDirty) setSlug(slugify(v));
  };

  const onSlugChange = (v: string) => {
    setSlug(slugify(v));
    setSlugDirty(true);
  };

  const submit = () => {
    setError(null);
    if (!label.trim()) {
      setError('Label is required.');
      return;
    }
    if (!slug) {
      setError('Slug is required.');
      return;
    }
    mutation.mutate({ label: label.trim(), slug, is_active: true });
  };

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <p
        className="mb-3 text-xs font-bold uppercase tracking-widest text-stone-900"
        style={{ fontFamily: 'Syne, ui-sans-serif' }}
      >
        Add social context
      </p>

      <div className="space-y-3">
        <div>
          <FieldLabel hint="Display name shown in capture forms. Example: 'With wife', 'With client', 'Alone'.">
            Label
          </FieldLabel>
          <TextInput value={label} onChange={onLabelChange} placeholder="With wife" />
        </div>

        <div>
          <FieldLabel hint="Stable identifier. Auto-generated from label. Claude matches on this exact string.">
            Slug
          </FieldLabel>
          <TextInput value={slug} onChange={onSlugChange} placeholder="with_wife" />
        </div>
      </div>

      {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

      <div className="mt-4 flex items-center justify-end gap-2">
        <GhostButton onClick={onDone}>Cancel</GhostButton>
        <PrimaryButton onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Add option'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function SocialContextRow({ opt }: { opt: SocialContextOption }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(opt.label);

  const update = useMutation({
    mutationFn: (payload: Partial<SocialContextOption>) => financeApi.updateSocialContext(opt.id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'social-contexts'] });
      setEditing(false);
    },
  });

  const deactivate = useMutation({
    mutationFn: () => financeApi.deactivateSocialContext(opt.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'social-contexts'] }),
  });

  const reactivate = useMutation({
    mutationFn: () => financeApi.updateSocialContext(opt.id, { is_active: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'social-contexts'] }),
  });

  if (editing) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <FieldLabel>Label</FieldLabel>
            <TextInput value={label} onChange={setLabel} />
          </div>
        </div>
        <div className="mt-3 flex items-center justify-end gap-2">
          <GhostButton onClick={() => setEditing(false)}>Cancel</GhostButton>
          <PrimaryButton
            onClick={() => update.mutate({ label: label.trim() })}
            disabled={update.isPending}
          >
            {update.isPending ? 'Saving...' : 'Save'}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-stone-900">{opt.label}</span>
            {!opt.is_active && (
              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-400">
                inactive
              </span>
            )}
          </div>
          <p
            className="mt-0.5 text-[11px] text-stone-400"
            style={{ fontFamily: 'ui-monospace, monospace' }}
          >
            {opt.slug}
          </p>
        </div>
        <div className="flex gap-2">
          <GhostButton onClick={() => setEditing(true)}>Edit</GhostButton>
          {opt.is_active ? (
            <GhostButton
              onClick={() => {
                if (confirm(`Deactivate "${opt.label}"? It disappears from capture but history stays.`)) {
                  deactivate.mutate();
                }
              }}
              disabled={deactivate.isPending}
            >
              Deactivate
            </GhostButton>
          ) : (
            <GhostButton onClick={() => reactivate.mutate()} disabled={reactivate.isPending}>
              Reactivate
            </GhostButton>
          )}
        </div>
      </div>
    </div>
  );
}

export function SocialContextsTab() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['finance', 'social-contexts'],
    queryFn: financeApi.getSocialContexts,
  });

  const seed = useMutation({
    mutationFn: () => financeApi.seedDefaultSocialContexts(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'social-contexts'] }),
  });

  const all = data ?? [];
  const visible = showInactive ? all : all.filter(s => s.is_active);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          Claude matches on these slugs when it infers social context. Slugs are stable, labels are display-only.
        </p>
        <div className="flex gap-2">
          <GhostButton onClick={() => setShowInactive(v => !v)}>
            {showInactive ? 'Active only' : 'Show inactive'}
          </GhostButton>
          {!showForm && <PrimaryButton onClick={() => setShowForm(true)}>+ New option</PrimaryButton>}
        </div>
      </div>

      {showForm && <NewSocialContextForm onDone={() => setShowForm(false)} />}

      {isLoading ? (
        <p className="text-sm text-stone-400">Loading...</p>
      ) : all.length === 0 ? (
        <div className="rounded-lg border border-stone-200 bg-white p-4">
          <p className="text-sm text-stone-600">
            No social contexts yet. Seed the starter list from default_social_contexts.json, or add your own.
          </p>
          <div className="mt-3 flex justify-end">
            <PrimaryButton onClick={() => seed.mutate()} disabled={seed.isPending}>
              {seed.isPending ? 'Seeding...' : 'Seed defaults'}
            </PrimaryButton>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-stone-400">No matching options.</p>
      ) : (
        <div className="space-y-2">
          {visible.map(opt => (
            <SocialContextRow key={opt.id} opt={opt} />
          ))}
        </div>
      )}
    </div>
  );
}

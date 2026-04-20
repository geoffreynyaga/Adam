import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { financeApi } from '@/api/finance.api';
import type { IncomeSourceOption } from '@/api/finance.api';

import { FieldLabel, GhostButton, PrimaryButton, TextInput } from './_atoms';

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function NewIncomeSourceForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [slug, setSlug] = useState('');
  const [slugDirty, setSlugDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: Partial<IncomeSourceOption>) => financeApi.createIncomeSource(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'income-sources'] });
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
        Add income source
      </p>

      <div className="space-y-3">
        <div>
          <FieldLabel hint="Display name shown in capture forms. Example: 'Job A salary', 'Freelance', 'Refunds'.">
            Label
          </FieldLabel>
          <TextInput value={label} onChange={onLabelChange} placeholder="Job A salary" />
        </div>

        <div>
          <FieldLabel hint="Stable identifier. Auto-generated from label. Keep it short — Claude matches on this.">
            Slug
          </FieldLabel>
          <TextInput value={slug} onChange={onSlugChange} placeholder="job_a_salary" />
        </div>
      </div>

      {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

      <div className="mt-4 flex items-center justify-end gap-2">
        <GhostButton onClick={onDone}>Cancel</GhostButton>
        <PrimaryButton onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Add source'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function IncomeSourceRow({ src }: { src: IncomeSourceOption }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(src.label);

  const update = useMutation({
    mutationFn: (payload: Partial<IncomeSourceOption>) => financeApi.updateIncomeSource(src.id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'income-sources'] });
      setEditing(false);
    },
  });

  const deactivate = useMutation({
    mutationFn: () => financeApi.deactivateIncomeSource(src.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'income-sources'] }),
  });

  const reactivate = useMutation({
    mutationFn: () => financeApi.updateIncomeSource(src.id, { is_active: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'income-sources'] }),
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
            <span className="truncate text-sm font-medium text-stone-900">{src.label}</span>
            {!src.is_active && (
              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-400">
                inactive
              </span>
            )}
          </div>
          <p
            className="mt-0.5 text-[11px] text-stone-400"
            style={{ fontFamily: 'ui-monospace, monospace' }}
          >
            {src.slug}
          </p>
        </div>
        <div className="flex gap-2">
          <GhostButton onClick={() => setEditing(true)}>Edit</GhostButton>
          {src.is_active ? (
            <GhostButton
              onClick={() => {
                if (confirm(`Deactivate "${src.label}"? It disappears from capture but history stays.`)) {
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

export function IncomeSourcesTab() {
  const [showForm, setShowForm] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['finance', 'income-sources'],
    queryFn: financeApi.getIncomeSources,
  });

  const all = data ?? [];
  const visible = showInactive ? all : all.filter(s => s.is_active);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          Claude uses these labels when direction=in. Slugs are stable, labels are display-only.
        </p>
        <div className="flex gap-2">
          <GhostButton onClick={() => setShowInactive(v => !v)}>
            {showInactive ? 'Active only' : 'Show inactive'}
          </GhostButton>
          {!showForm && <PrimaryButton onClick={() => setShowForm(true)}>+ New source</PrimaryButton>}
        </div>
      </div>

      {showForm && <NewIncomeSourceForm onDone={() => setShowForm(false)} />}

      {isLoading ? (
        <p className="text-sm text-stone-400">Loading...</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-stone-400">No income sources yet.</p>
      ) : (
        <div className="space-y-2">
          {visible.map(src => (
            <IncomeSourceRow key={src.id} src={src} />
          ))}
        </div>
      )}
    </div>
  );
}

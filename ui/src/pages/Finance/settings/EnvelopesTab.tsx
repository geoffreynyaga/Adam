import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { financeApi } from '@/api/finance.api';
import type { Envelope } from '@/api/finance.api';

import {
  ENVELOPE_CATEGORIES,
  FieldLabel,
  GhostButton,
  PrimaryButton,
  ROLLOVER_OPTIONS,
  SelectInput,
  TextInput,
} from './_atoms';

type FormState = {
  name: string;
  category: string;
  allocated_kes: string;
  is_fixed: boolean;
  rollover_behaviour: string;
  priority: string;
};

const blankForm = (): FormState => ({
  name: '',
  category: 'household',
  allocated_kes: '',
  is_fixed: false,
  rollover_behaviour: 'reset',
  priority: '5',
});

function toPayload(form: FormState): Partial<Envelope> {
  return {
    name: form.name.trim(),
    category: form.category,
    allocated_kes: form.allocated_kes,
    is_fixed: form.is_fixed,
    rollover_behaviour: form.rollover_behaviour,
    priority: Number(form.priority) || 5,
  };
}

function NewEnvelopeForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(blankForm());
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: Partial<Envelope>) => financeApi.createEnvelope(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance'] });
      setForm(blankForm());
      onDone();
    },
    onError: (err: Error) => setError(err.message),
  });

  const submit = () => {
    setError(null);
    if (!form.name.trim()) {
      setError('Name is required.');
      return;
    }
    if (!form.allocated_kes.trim()) {
      setError('Allocation amount is required.');
      return;
    }
    mutation.mutate(toPayload(form));
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <p
        className="mb-3 text-xs font-bold uppercase tracking-widest text-stone-900"
        style={{ fontFamily: 'Syne, ui-sans-serif' }}
      >
        Add envelope (current cycle)
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <FieldLabel hint="Short identifier. Example: 'Groceries', 'Fuel', 'Eating out'.">
            Name
          </FieldLabel>
          <TextInput value={form.name} onChange={v => set('name', v)} placeholder="Groceries" />
        </div>

        <div>
          <FieldLabel>Category</FieldLabel>
          <SelectInput value={form.category} onChange={v => set('category', v)}>
            {ENVELOPE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectInput>
        </div>

        <div>
          <FieldLabel hint="KES allocated to this envelope for the current cycle.">
            Allocated (KES)
          </FieldLabel>
          <TextInput
            type="number"
            value={form.allocated_kes}
            onChange={v => set('allocated_kes', v)}
            placeholder="15000"
          />
        </div>

        <div>
          <FieldLabel hint="Fixed envelopes are paid first and cannot be deferred.">Fixed?</FieldLabel>
          <SelectInput
            value={form.is_fixed ? 'yes' : 'no'}
            onChange={v => set('is_fixed', v === 'yes')}
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </SelectInput>
        </div>

        <div>
          <FieldLabel hint="Lower number = higher priority in runway allocation.">Priority</FieldLabel>
          <TextInput type="number" value={form.priority} onChange={v => set('priority', v)} />
        </div>

        <div className="col-span-2">
          <FieldLabel hint="What happens to unspent allocation at cycle close.">Rollover</FieldLabel>
          <SelectInput
            value={form.rollover_behaviour}
            onChange={v => set('rollover_behaviour', v)}
          >
            {ROLLOVER_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectInput>
        </div>
      </div>

      {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

      <div className="mt-4 flex items-center justify-end gap-2">
        <GhostButton onClick={onDone}>Cancel</GhostButton>
        <PrimaryButton onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Add envelope'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function EnvelopeRow({ env }: { env: Envelope }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormState>({
    name: env.name,
    category: env.category,
    allocated_kes: env.allocated_kes,
    is_fixed: env.is_fixed,
    rollover_behaviour: env.rollover_behaviour,
    priority: String(env.priority),
  });

  const update = useMutation({
    mutationFn: (payload: Partial<Envelope>) => financeApi.updateEnvelope(env.id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance'] });
      setEditing(false);
    },
  });

  const remove = useMutation({
    mutationFn: () => financeApi.deleteEnvelope(env.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance'] }),
  });

  const isCommitmentBacked = env.commitment !== null;

  if (!editing) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium text-stone-900">{env.name}</span>
              <span className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-500">
                {env.category}
              </span>
              {env.is_fixed && (
                <span className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-400">
                  fixed
                </span>
              )}
              {isCommitmentBacked && (
                <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-500">
                  commitment
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-stone-400">
              {parseFloat(env.allocated_kes).toLocaleString()} KES · priority {env.priority} · {env.rollover_behaviour}
            </p>
          </div>
          <div className="flex gap-2">
            {isCommitmentBacked ? (
              <span className="text-[11px] text-stone-400">Managed under Commitments</span>
            ) : (
              <>
                <GhostButton onClick={() => setEditing(true)}>Edit</GhostButton>
                <GhostButton
                  onClick={() => {
                    if (confirm(`Delete envelope "${env.name}"?`)) remove.mutate();
                  }}
                  disabled={remove.isPending}
                >
                  Delete
                </GhostButton>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <FieldLabel>Name</FieldLabel>
          <TextInput value={form.name} onChange={v => set('name', v)} />
        </div>
        <div>
          <FieldLabel>Category</FieldLabel>
          <SelectInput value={form.category} onChange={v => set('category', v)}>
            {ENVELOPE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectInput>
        </div>
        <div>
          <FieldLabel>Allocated (KES)</FieldLabel>
          <TextInput
            type="number"
            value={form.allocated_kes}
            onChange={v => set('allocated_kes', v)}
          />
        </div>
        <div>
          <FieldLabel>Fixed?</FieldLabel>
          <SelectInput
            value={form.is_fixed ? 'yes' : 'no'}
            onChange={v => set('is_fixed', v === 'yes')}
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </SelectInput>
        </div>
        <div>
          <FieldLabel>Priority</FieldLabel>
          <TextInput type="number" value={form.priority} onChange={v => set('priority', v)} />
        </div>
        <div className="col-span-2">
          <FieldLabel>Rollover</FieldLabel>
          <SelectInput
            value={form.rollover_behaviour}
            onChange={v => set('rollover_behaviour', v)}
          >
            {ROLLOVER_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectInput>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        <GhostButton onClick={() => setEditing(false)}>Cancel</GhostButton>
        <PrimaryButton
          onClick={() => update.mutate(toPayload(form))}
          disabled={update.isPending}
        >
          {update.isPending ? 'Saving...' : 'Save'}
        </PrimaryButton>
      </div>
    </div>
  );
}

export function EnvelopesTab() {
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['finance', 'envelopes'],
    queryFn: financeApi.getEnvelopes,
  });

  const envelopes = [...(data ?? [])].sort(
    (a, b) => a.priority - b.priority || a.name.localeCompare(b.name),
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          Current cycle only. Commitment-backed envelopes are managed under Commitments.
        </p>
        {!showForm && (
          <PrimaryButton onClick={() => setShowForm(true)}>+ New envelope</PrimaryButton>
        )}
      </div>

      {showForm && <NewEnvelopeForm onDone={() => setShowForm(false)} />}

      {isLoading ? (
        <p className="text-sm text-stone-400">Loading...</p>
      ) : envelopes.length === 0 ? (
        <p className="text-sm text-stone-400">No envelopes in this cycle yet.</p>
      ) : (
        <div className="space-y-2">
          {envelopes.map(env => (
            <EnvelopeRow key={env.id} env={env} />
          ))}
        </div>
      )}
    </div>
  );
}

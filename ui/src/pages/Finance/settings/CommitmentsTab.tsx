import type { CommitmentKind, CommitmentStatus, FinancialCommitment } from '@/api/finance.api';
import {
  ENVELOPE_CATEGORIES,
  FieldLabel,
  GhostButton,
  PrimaryButton,
  ROLLOVER_OPTIONS,
  SelectInput,
  TextAreaInput,
  TextInput,
} from './_atoms';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { financeApi } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';
import { useState } from 'react';

type FormState = {
  name: string;
  kind: CommitmentKind;
  envelope_category: string;
  monthly_amount_kes: string;
  total_amount_kes: string;
  start_date: string;
  end_date: string;
  priority: string;
  is_fixed: boolean;
  rollover_behaviour: string;
  notes: string;
  context: number | null;
};

const blankForm = (): FormState => ({
  name: '',
  kind: 'open_ended',
  envelope_category: 'fixed',
  monthly_amount_kes: '',
  total_amount_kes: '',
  start_date: new Date().toISOString().slice(0, 10),
  end_date: '',
  priority: '5',
  is_fixed: true,
  rollover_behaviour: 'reset',
  notes: '',
  context: null,
});

function toPayload(form: FormState): Partial<FinancialCommitment> {
  const payload: Partial<FinancialCommitment> = {
    name: form.name.trim(),
    kind: form.kind,
    envelope_category: form.envelope_category,
    monthly_amount_kes: form.monthly_amount_kes,
    start_date: form.start_date,
    priority: Number(form.priority) || 5,
    is_fixed: form.is_fixed,
    rollover_behaviour: form.rollover_behaviour,
    notes: form.notes,
    context: form.context,
  };
  if (form.kind === 'capped' && form.total_amount_kes.trim()) {
    payload.total_amount_kes = form.total_amount_kes;
  }
  if (form.end_date) {
    payload.end_date = form.end_date;
  }
  return payload;
}

function statusLabel(status: CommitmentStatus): string {
  return {
    active: 'Active',
    paused: 'Paused',
    completed: 'Completed',
    cancelled: 'Cancelled',
  }[status];
}

function NewCommitmentForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(blankForm());
  const [error, setError] = useState<string | null>(null);

  const { data: jobContexts = [] } = useQuery({ queryKey: ['job-contexts'], queryFn: getJobContexts });

  const mutation = useMutation({
    mutationFn: (payload: Partial<FinancialCommitment>) => financeApi.createCommitment(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'commitments'] });
      qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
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
    if (!form.monthly_amount_kes.trim()) {
      setError('Monthly amount is required.');
      return;
    }
    if (form.kind === 'capped' && !form.total_amount_kes.trim()) {
      setError('Capped commitments need a total amount.');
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
        Add commitment
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <FieldLabel hint="Short identifier used across envelopes and history. Example: 'Dad land loan', 'Rent', 'House help'.">
            Name
          </FieldLabel>
          <TextInput value={form.name} onChange={v => set('name', v)} placeholder="Dad land loan" />
        </div>

        <div>
          <FieldLabel hint="Capped = there is a payoff total. Open-ended = indefinite support.">
            Kind
          </FieldLabel>
          <SelectInput value={form.kind} onChange={v => set('kind', v as CommitmentKind)}>
            <option value="open_ended">Open-ended</option>
            <option value="capped">Capped</option>
          </SelectInput>
        </div>

        <div>
          <FieldLabel hint="Which envelope category this spend belongs to in every cycle.">
            Envelope category
          </FieldLabel>
          <SelectInput value={form.envelope_category} onChange={v => set('envelope_category', v)}>
            {ENVELOPE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectInput>
        </div>

        <div>
          <FieldLabel hint="KES allocated to this commitment every cycle.">
            Monthly amount (KES)
          </FieldLabel>
          <TextInput
            type="number"
            value={form.monthly_amount_kes}
            onChange={v => set('monthly_amount_kes', v)}
            placeholder="25000"
          />
        </div>

        {form.kind === 'capped' && (
          <div>
            <FieldLabel hint="Total still owed. Once lifetime_paid reaches this, the commitment completes.">
              Total payoff (KES)
            </FieldLabel>
            <TextInput
              type="number"
              value={form.total_amount_kes}
              onChange={v => set('total_amount_kes', v)}
              placeholder="1200000"
            />
          </div>
        )}

        <div>
          <FieldLabel hint="The first cycle this commitment appears in.">Start date</FieldLabel>
          <TextInput type="date" value={form.start_date} onChange={v => set('start_date', v)} />
        </div>

        <div>
          <FieldLabel hint="Optional. If set, no envelope is seeded after this date.">
            End date
          </FieldLabel>
          <TextInput type="date" value={form.end_date} onChange={v => set('end_date', v)} />
        </div>

        <div>
          <FieldLabel hint="Lower number = higher priority in runway allocation. 1-10.">
            Priority
          </FieldLabel>
          <TextInput type="number" value={form.priority} onChange={v => set('priority', v)} />
        </div>

        <div>
          <FieldLabel hint="Fixed commitments are paid first and cannot be deferred.">Fixed?</FieldLabel>
          <SelectInput
            value={form.is_fixed ? 'yes' : 'no'}
            onChange={v => set('is_fixed', v === 'yes')}
          >
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </SelectInput>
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

        <div className="col-span-2">
          <FieldLabel hint="Freeform context: contact info, conditions, renegotiation dates.">
            Notes
          </FieldLabel>
          <TextAreaInput value={form.notes} onChange={v => set('notes', v)} rows={3} />
        </div>

        <div className="col-span-2">
          <FieldLabel hint="Job context this commitment belongs to. Transactions against its envelope will default to this context.">
            Job context
          </FieldLabel>
          <SelectInput value={String(form.context ?? '')} onChange={v => set('context', v ? Number(v) : null)}>
            <option value="">No context (use finance default)</option>
            {(jobContexts as { id: number; name: string; slug: string }[]).map(ctx => (
              <option key={ctx.id} value={ctx.id}>
                {ctx.name}
              </option>
            ))}
          </SelectInput>
        </div>
      </div>

      {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

      <div className="mt-4 flex items-center justify-end gap-2">
        <GhostButton onClick={onDone}>Cancel</GhostButton>
        <PrimaryButton onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Add commitment'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function CommitmentRow({ c }: { c: FinancialCommitment }) {
  const qc = useQueryClient();
  const lifetime = parseFloat(c.lifetime_paid_kes || '0');
  const total = c.total_amount_kes ? parseFloat(c.total_amount_kes) : null;
  const pct = total && total > 0 ? Math.min(100, Math.round((lifetime / total) * 100)) : null;

  const cancel = useMutation({
    mutationFn: () => financeApi.cancelCommitment(c.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'commitments'] });
      qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
    },
  });

  const togglePause = useMutation({
    mutationFn: () =>
      financeApi.updateCommitment(c.id, {
        status: c.status === 'active' ? 'paused' : 'active',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'commitments'] });
      qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
    },
  });

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-stone-900">{c.name}</span>
            <span className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-500">
              {c.envelope_category}
            </span>
            <span
              className={
                'rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ' +
                (c.status === 'active'
                  ? 'bg-stone-900 text-white'
                  : c.status === 'paused'
                    ? 'bg-stone-200 text-stone-700'
                    : 'bg-stone-100 text-stone-400')
              }
            >
              {statusLabel(c.status)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-stone-400">
            {parseFloat(c.monthly_amount_kes).toLocaleString()} KES / cycle · {c.kind === 'capped' ? 'capped' : 'open-ended'} ·
            {c.is_fixed ? ' fixed' : ' flexible'} · priority {c.priority}
          </p>
          {c.notes && <p className="mt-1.5 text-xs text-stone-500">{c.notes}</p>}
        </div>
        <div className="shrink-0 text-right text-[11px]">
          <p className="font-medium text-stone-700">{lifetime.toLocaleString()} paid</p>
          {total && (
            <p className="text-stone-400">
              of {total.toLocaleString()} {pct !== null && `(${pct}%)`}
            </p>
          )}
        </div>
      </div>

      {total && pct !== null && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full bg-stone-400" style={{ width: `${pct}%` }} />
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        {c.status !== 'cancelled' && c.status !== 'completed' && (
          <>
            <GhostButton onClick={() => togglePause.mutate()} disabled={togglePause.isPending}>
              {c.status === 'active' ? 'Pause' : 'Resume'}
            </GhostButton>
            <GhostButton
              onClick={() => {
                if (confirm(`Cancel commitment "${c.name}"? No new envelopes will seed.`)) {
                  cancel.mutate();
                }
              }}
              disabled={cancel.isPending}
            >
              Cancel
            </GhostButton>
          </>
        )}
      </div>
    </div>
  );
}

export function CommitmentsTab() {
  const [showForm, setShowForm] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['finance', 'commitments'],
    queryFn: financeApi.getCommitments,
  });

  const commitments = data ?? [];
  const visible = showAll
    ? commitments
    : commitments.filter(c => c.status === 'active' || c.status === 'paused');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {commitments.length === 0
            ? 'No commitments yet.'
            : `${visible.length} shown${showAll ? '' : ` (of ${commitments.length})`}`}
        </p>
        <div className="flex gap-2">
          <GhostButton onClick={() => setShowAll(v => !v)}>
            {showAll ? 'Active only' : 'Show all'}
          </GhostButton>
          {!showForm && (
            <PrimaryButton onClick={() => setShowForm(true)}>+ New commitment</PrimaryButton>
          )}
        </div>
      </div>

      {showForm && <NewCommitmentForm onDone={() => setShowForm(false)} />}

      {isLoading ? (
        <p className="text-sm text-stone-400">Loading...</p>
      ) : (
        <div className="space-y-2.5">
          {visible.map(c => (
            <CommitmentRow key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

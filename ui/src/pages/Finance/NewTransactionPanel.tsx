import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { financeApi } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';
import type { Envelope, MoodTag } from '@/api/finance.api';

import { FieldLabel, SelectInput, TextInput } from './settings/_atoms';

interface NewTransactionPanelProps {
  open: boolean;
  onClose: () => void;
  envelopes: Envelope[];
}

type Direction = 'out' | 'in';
type Status = 'paid' | 'pending' | 'voided';

const MOOD_OPTIONS: { value: MoodTag; label: string }[] = [
  { value: '', label: '—' },
  { value: 'happy', label: 'Happy' },
  { value: 'sad', label: 'Sad' },
  { value: 'angry', label: 'Angry' },
  { value: 'ashamed', label: 'Ashamed' },
  { value: 'anxious', label: 'Anxious' },
  { value: 'guilty', label: 'Guilty' },
  { value: 'celebratory', label: 'Celebratory' },
  { value: 'neutral', label: 'Neutral' },
];

const BASE_FORM = {
  direction: 'out' as Direction,
  status: 'paid' as Status,
  amount_kes: '',
  occurred_at: new Date().toISOString().slice(0, 16),
  payment_method: 'mpesa',
  counterparty: '',
  counterparty_contact: null as number | null,
  note: '',
  envelope: '',
  context: null as number | null,
  location_class: 'unknown',
  alcohol_involved: false,
  is_cash_advance: false,
  income_source: '',
  social_context: '',
  mood: '' as MoodTag,
};

type FormState = typeof BASE_FORM;

// ─── Searchable envelope picker ───────────────────────────────────────────────

interface EnvelopePickerProps {
  envelopes: Envelope[];
  value: string;
  onChange: (v: string) => void;
}

function EnvelopePicker({ envelopes, value, onChange }: EnvelopePickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selected = envelopes.find(e => String(e.id) === value);
  const filtered = query
    ? envelopes.filter(e => e.name.toLowerCase().includes(query.toLowerCase()))
    : envelopes;

  function pick(id: string) {
    onChange(id);
    setQuery('');
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        type="text"
        value={open ? query : (selected?.name ?? '')}
        onChange={e => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search envelopes..."
        className="w-full px-3 py-2 text-sm transition-colors border rounded-lg border-stone-200 text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      />
      {value && !open && (
        <button
          type="button"
          onClick={() => { onChange(''); setQuery(''); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs px-1"
        >
          x
        </button>
      )}
      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-stone-200 rounded-lg shadow-lg max-h-52 overflow-y-auto">
          <button
            type="button"
            onMouseDown={() => pick('')}
            className="w-full text-left px-3 py-2 text-sm text-stone-400 hover:bg-stone-50"
          >
            No envelope
          </button>
          {filtered.map(e => (
            <button
              key={e.id}
              type="button"
              onMouseDown={() => pick(String(e.id))}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-stone-50 ${String(e.id) === value ? 'text-orange-600 font-medium' : 'text-stone-800'}`}
            >
              {e.name}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-2 text-xs text-stone-400">No match</p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Searchable contact picker ────────────────────────────────────────────────

interface Contact {
  id: number;
  full_name: string;
  handle?: string;
  context?: { id: number; name: string; slug: string } | null;
}

interface ContactPickerProps {
  contacts: Contact[];
  value: number | null;
  onChange: (id: number | null) => void;
  filterContextId?: number | null;
}

function ContactPicker({ contacts, value, onChange, filterContextId }: ContactPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const scoped = filterContextId
    ? contacts.filter(c => c.context?.id === filterContextId)
    : contacts;

  const selected = scoped.find(c => c.id === value) ?? contacts.find(c => c.id === value);
  const filtered = query
    ? scoped.filter(c =>
        c.full_name.toLowerCase().includes(query.toLowerCase()) ||
        (c.handle ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : scoped;

  function pick(id: number | null) {
    onChange(id);
    setQuery('');
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        type="text"
        value={open ? query : (selected ? `${selected.full_name}${selected.handle ? ` @${selected.handle}` : ''}` : '')}
        onChange={e => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search contacts..."
        className="w-full px-3 py-2 text-sm transition-colors border rounded-lg border-stone-200 text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      />
      {value !== null && !open && (
        <button
          type="button"
          onClick={() => { onChange(null); setQuery(''); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs px-1"
        >
          x
        </button>
      )}
      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-stone-200 rounded-lg shadow-lg max-h-52 overflow-y-auto">
          <button
            type="button"
            onMouseDown={() => pick(null)}
            className="w-full text-left px-3 py-2 text-sm text-stone-400 hover:bg-stone-50"
          >
            No contact
          </button>
          {filtered.map(c => (
            <button
              key={c.id}
              type="button"
              onMouseDown={() => pick(c.id)}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-stone-50 ${c.id === value ? 'text-orange-600 font-medium' : 'text-stone-800'}`}
            >
              {c.full_name}
              {c.handle && <span className="ml-1 text-xs text-stone-400">@{c.handle}</span>}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-2 text-xs text-stone-400">No match</p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

export function NewTransactionPanel({ open, onClose, envelopes }: NewTransactionPanelProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(BASE_FORM);
  const [error, setError] = useState('');

  const { data: settings } = useQuery({
    queryKey: ['finance', 'settings'],
    queryFn: financeApi.getSettings,
    enabled: open,
    staleTime: 60_000,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: open,
    staleTime: 300_000,
  });

  const { data: incomeSources = [] } = useQuery({
    queryKey: ['finance', 'income-sources'],
    queryFn: financeApi.getIncomeSources,
    enabled: open,
  });

  const { data: socialContexts = [] } = useQuery({
    queryKey: ['finance', 'social-contexts'],
    queryFn: financeApi.getSocialContexts,
    enabled: open,
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ['people', 'contacts'],
    queryFn: getPeopleList,
    enabled: open,
  });

  // Seed context from settings default once loaded, only if the user hasn't already changed it.
  useEffect(() => {
    if (settings?.default_context !== undefined) {
      setForm(f => f.context === null ? { ...f, context: settings.default_context } : f);
    }
  }, [settings?.default_context]);

  const set = <K extends keyof FormState>(field: K, value: FormState[K]) =>
    setForm(f => ({ ...f, [field]: value }));

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => financeApi.createTransaction(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance'] });
      handleClose();
    },
    onError: () => setError('Could not save transaction. Please try again.'),
  });

  function handleClose() {
    onClose();
    setTimeout(() => {
      setForm({ ...BASE_FORM, context: settings?.default_context ?? null });
      setError('');
    }, 300);
  }

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form.amount_kes) {
      setError('Amount is required.');
      return;
    }
    setError('');

    const payload: Record<string, unknown> = {
      direction: form.direction,
      status: form.status,
      amount_kes: form.amount_kes,
      occurred_at: form.occurred_at,
      payment_method: form.payment_method,
      counterparty: form.counterparty,
      note: form.note,
      location_class: form.location_class,
      alcohol_involved: form.alcohol_involved,
      is_cash_advance: form.payment_method === 'credit_card' ? form.is_cash_advance : false,
    };
    if (form.envelope) payload.envelope = Number(form.envelope);
    if (form.context !== null) payload.context = form.context;
    if (form.counterparty_contact !== null) payload.counterparty_contact = form.counterparty_contact;
    if (form.mood) payload.mood = form.mood;
    if (form.social_context) payload.social_context = form.social_context;
    if (form.direction === 'in' && form.income_source) payload.income_source = form.income_source;

    mutation.mutate(payload);
  }

  const isCredit = form.payment_method === 'credit_card';
  const isIn = form.direction === 'in';

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/20"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
          />

          <motion.div
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col bg-white shadow-xl sm:w-[420px] sm:max-w-[420px]"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <div className="flex items-center justify-between flex-shrink-0 px-4 py-5 border-b border-stone-100 sm:px-6">
              <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                New Transaction
              </p>
              <button
                onClick={handleClose}
                className="p-1 -mr-1 transition-colors text-stone-400 hover:text-stone-700"
                aria-label="Close"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 px-4 py-5 space-y-5 overflow-y-auto sm:px-6">
              <div className="flex gap-3">
                <div className="flex-1">
                  <FieldLabel>Direction</FieldLabel>
                  <SelectInput value={form.direction} onChange={v => set('direction', v as Direction)}>
                    <option value="out">Out</option>
                    <option value="in">In</option>
                  </SelectInput>
                </div>
                <div className="flex-1">
                  <FieldLabel>Status</FieldLabel>
                  <SelectInput value={form.status} onChange={v => set('status', v as Status)}>
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="voided">Voided</option>
                  </SelectInput>
                </div>
              </div>

              <div>
                <FieldLabel>Amount (KES) *</FieldLabel>
                <TextInput
                  type="number"
                  value={form.amount_kes}
                  onChange={v => set('amount_kes', v)}
                  placeholder="0"
                />
              </div>

              <div>
                <FieldLabel hint="Filters the contact list below. Defaults to your Finance settings default.">Job context</FieldLabel>
                <SelectInput
                  value={String(form.context ?? '')}
                  onChange={v => {
                    set('context', v ? Number(v) : null);
                    set('counterparty_contact', null);
                  }}
                >
                  <option value="">Personal (fallback)</option>
                  {(jobContexts as { id: number; name: string }[]).map(ctx => (
                    <option key={ctx.id} value={ctx.id}>{ctx.name}</option>
                  ))}
                </SelectInput>
              </div>

              <div>
                <FieldLabel>Counterparty</FieldLabel>
                <TextInput
                  value={form.counterparty}
                  onChange={v => set('counterparty', v)}
                  placeholder="Carrefour, Shell, @wife..."
                />
              </div>

              <div>
                <FieldLabel hint="Optional. Link to a contact record. Filtered by the job context above.">Counterparty contact</FieldLabel>
                <ContactPicker
                  contacts={contacts as Contact[]}
                  value={form.counterparty_contact}
                  onChange={id => set('counterparty_contact', id)}
                  filterContextId={form.context}
                />
              </div>

              {!isIn && (
                <div>
                  <FieldLabel hint="Which commitment envelope does this spend belong to?">Commitment</FieldLabel>
                  <EnvelopePicker
                    envelopes={envelopes}
                    value={form.envelope}
                    onChange={v => set('envelope', v)}
                  />
                </div>
              )}

              {isIn && (
                <div>
                  <FieldLabel hint="Manage the list under Settings > Income sources.">Income source</FieldLabel>
                  <SelectInput value={form.income_source} onChange={v => set('income_source', v)}>
                    <option value="">Select source...</option>
                    {incomeSources
                      .filter(s => s.is_active)
                      .map(s => (
                        <option key={s.id} value={s.slug}>
                          {s.label}
                        </option>
                      ))}
                  </SelectInput>
                </div>
              )}

              <div className="flex gap-3">
                <div className="flex-1">
                  <FieldLabel>Payment method</FieldLabel>
                  <SelectInput value={form.payment_method} onChange={v => set('payment_method', v)}>
                    <option value="mpesa">M-Pesa</option>
                    <option value="card">Card</option>
                    <option value="credit_card">Credit card</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="unknown">Unknown</option>
                  </SelectInput>
                </div>
                <div className="flex-1">
                  <FieldLabel>Location</FieldLabel>
                  <SelectInput value={form.location_class} onChange={v => set('location_class', v)}>
                    <option value="unknown">Unknown</option>
                    <option value="at_home">At home</option>
                    <option value="out_of_home">Out of home</option>
                  </SelectInput>
                </div>
              </div>

              <div>
                <FieldLabel hint="Optional. How did you feel at the time? Powers spend-vs-mood analysis.">
                  Mood
                </FieldLabel>
                <SelectInput value={form.mood} onChange={v => set('mood', v as MoodTag)}>
                  {MOOD_OPTIONS.map(o => (
                    <option key={o.value || 'none'} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </SelectInput>
              </div>

              <div>
                <FieldLabel hint="Optional. Who were you with? Manage the list under Settings > Social contexts.">
                  Social context
                </FieldLabel>
                <SelectInput value={form.social_context} onChange={v => set('social_context', v)}>
                  <option value="">—</option>
                  {socialContexts
                    .filter(o => o.is_active)
                    .map(o => (
                      <option key={o.id} value={o.slug}>
                        {o.label}
                      </option>
                    ))}
                </SelectInput>
              </div>

              <div>
                <FieldLabel>Context flags</FieldLabel>
                <label
                  className="flex items-center gap-2.5 text-sm text-stone-600 cursor-pointer"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  <input
                    type="checkbox"
                    checked={form.alcohol_involved}
                    onChange={e => set('alcohol_involved', e.target.checked)}
                    className="w-4 h-4 rounded border-stone-300 text-[#EA580C] focus:ring-orange-200"
                  />
                  Alcohol involved
                </label>

                {isCredit && !isIn && (
                  <label
                    className="flex items-start gap-2.5 mt-2 text-sm text-stone-600 cursor-pointer"
                    style={{ fontFamily: 'Inter, ui-sans-serif' }}
                  >
                    <input
                      type="checkbox"
                      checked={form.is_cash_advance}
                      onChange={e => set('is_cash_advance', e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-stone-300 text-[#EA580C] focus:ring-orange-200"
                    />
                    <span>
                      Cash advance
                      <span className="block text-xs text-stone-400 mt-0.5">
                        M-Pesa send from card or ATM. Triggers 16% fee event.
                      </span>
                    </span>
                  </label>
                )}
              </div>

              <div>
                <FieldLabel>Note</FieldLabel>
                <TextInput
                  value={form.note}
                  onChange={v => set('note', v)}
                  placeholder="Optional detail..."
                />
              </div>

              <div>
                <FieldLabel>Date and time</FieldLabel>
                <input
                  type="datetime-local"
                  value={form.occurred_at}
                  onChange={e => set('occurred_at', e.target.value)}
                  className="w-full px-3 py-2 text-sm transition-colors border rounded-lg border-stone-200 text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                />
              </div>

              {error && (
                <p className="text-sm text-red-600" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                  {error}
                </p>
              )}

              <div className="flex gap-3 pt-1 pb-4">
                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className="flex-1 py-2.5 text-sm font-bold text-white bg-[#EA580C] rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  {mutation.isPending ? 'Saving...' : 'Save transaction'}
                </button>
              </div>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

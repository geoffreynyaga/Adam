import { AnimatePresence, motion } from 'framer-motion';
import type { Envelope, Transaction, TransactionStatus } from '@/api/finance.api';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { financeApi } from '@/api/finance.api';
import { getPeopleList } from '@/api/people.api';

// ─── FieldLabel ───────────────────────────────────────────────────────────────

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

// ─── Contact picker ───────────────────────────────────────────────────────────

interface ApiContact {
  id: number;
  full_name: string;
  handle: string | null;
}

interface ContactPickerProps {
  contacts: ApiContact[];
  selectedId: number | null;
  onChange: (id: number | null) => void;
}

function ContactPicker({ contacts, selectedId, onChange }: ContactPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = contacts.find(c => c.id === selectedId) ?? null;

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = contacts.filter(c => c.id !== selectedId);
    if (!q) return pool.slice(0, 8);
    return pool
      .filter(c => c.full_name.toLowerCase().includes(q) || (c.handle ?? '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, contacts, selectedId]);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <div ref={ref} className="relative">
      {selected && (
        <div className="flex items-center gap-1.5 mb-2">
          <span className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 bg-orange-50 border border-orange-200 rounded-full text-xs text-orange-800">
            {selected.handle ? `@${selected.handle}` : selected.full_name}
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex items-center justify-center w-3.5 h-3.5 rounded-full hover:bg-orange-200 transition-colors text-orange-500"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </span>
        </div>
      )}
      <div className="relative">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-300 pointer-events-none" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder={selected ? 'Change contact…' : 'Search by name or @handle…'}
          className="w-full border border-stone-200 rounded-lg pl-8 pr-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
        />
      </div>
      {open && suggestions.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full bg-white border border-stone-200 rounded-lg shadow-md overflow-hidden">
          {suggestions.map(c => (
            <li key={c.id}>
              <button
                type="button"
                onPointerDown={e => { e.preventDefault(); onChange(c.id); setQuery(''); setOpen(false); }}
                className="w-full flex items-center justify-between px-3 py-2 text-sm hover:bg-stone-50 transition-colors text-left"
              >
                <span className="font-medium text-stone-800">{c.full_name}</span>
                {c.handle && <span className="text-xs text-stone-400">@{c.handle}</span>}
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

interface EnvelopePickerProps {
  envelopes: Envelope[];
  selectedId: number | null;
  onChange: (id: number | null) => void;
}

function EnvelopePicker({ envelopes, selectedId, onChange }: EnvelopePickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = envelopes.find(e => e.id === selectedId) ?? null;

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return envelopes.slice(0, 12);
    return envelopes
      .filter(e =>
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [query, envelopes]);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <div ref={ref} className="relative">
      {selected && (
        <div className="flex items-center gap-1.5 mb-2">
          <span className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 bg-orange-50 border border-orange-200 rounded-full text-xs text-orange-800">
            {selected.name}
            <span className="text-orange-500/80">· {selected.category}</span>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex items-center justify-center w-3.5 h-3.5 rounded-full hover:bg-orange-200 transition-colors text-orange-500"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </span>
        </div>
      )}
      <div className="relative">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-300 pointer-events-none" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder={selected ? 'Change envelope…' : 'Search envelope by name or category…'}
          className="w-full border border-stone-200 rounded-lg pl-8 pr-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
        />
      </div>
      {open && (
        <ul className="absolute z-10 mt-1 w-full bg-white border border-stone-200 rounded-lg shadow-md overflow-hidden">
          <li>
            <button
              type="button"
              onPointerDown={e => { e.preventDefault(); onChange(null); setQuery(''); setOpen(false); }}
              className="w-full px-3 py-2 text-sm text-left text-stone-400 hover:bg-stone-50 transition-colors"
            >
              No envelope
            </button>
          </li>
          {suggestions.map(env => (
            <li key={env.id}>
              <button
                type="button"
                onPointerDown={e => { e.preventDefault(); onChange(env.id); setQuery(''); setOpen(false); }}
                className="w-full flex items-center justify-between px-3 py-2 text-sm hover:bg-stone-50 transition-colors text-left"
              >
                <span className="font-medium text-stone-800">{env.name}</span>
                <span className="text-xs text-stone-400">{env.category}</span>
              </button>
            </li>
          ))}
          {suggestions.length === 0 && (
            <li className="px-3 py-2 text-xs text-stone-400">No matches found.</li>
          )}
        </ul>
      )}
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface EditTransactionPanelProps {
  transaction: Transaction | null;
  envelopes: Envelope[];
  onClose: () => void;
}

export function EditTransactionPanel({ transaction, envelopes, onClose }: EditTransactionPanelProps) {
  const queryClient = useQueryClient();
  const open = transaction !== null;

  const [amount, setAmount] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [counterpartyContactId, setCounterpartyContactId] = useState<number | null>(null);
  const [envelopeId, setEnvelopeId] = useState<number | null>(null);
  const [txStatus, setTxStatus] = useState<TransactionStatus>('pending');
  const [error, setError] = useState('');

  useEffect(() => {
    if (transaction) {
      setAmount(parseFloat(transaction.amount_kes).toString());
      setCounterparty(transaction.counterparty ?? '');
      setCounterpartyContactId(transaction.counterparty_contact);
      setEnvelopeId(transaction.envelope);
      setTxStatus(transaction.status);
      setError('');
    }
  }, [transaction?.id]);

  const { data: allContacts = [] } = useQuery({
    queryKey: ['people'],
    queryFn: getPeopleList,
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      financeApi.updateTransaction(transaction!.id, payload as Partial<Transaction>),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      onClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not save changes. Try again.');
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Amount must be a positive number.');
      return;
    }
    setError('');
    mutation.mutate({
      amount_kes: parsedAmount.toString(),
      counterparty: counterparty.trim(),
      counterparty_contact: counterpartyContactId,
      envelope: envelopeId,
      status: txStatus,
    });
  }

  const cycleEnvelopes = envelopes.filter(e => transaction?.direction === 'out' || true);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/20"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />

          <motion.div
            className="fixed right-0 top-0 bottom-0 z-50 w-[420px] bg-white shadow-xl flex flex-col"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-stone-100 flex-shrink-0">
              <div>
                <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                  Edit Transaction
                </p>
                <p className="text-xs text-stone-400 mt-0.5">
                  {transaction?.direction === 'out' ? 'Spend' : 'Income'} &middot;{' '}
                  {new Date(transaction?.occurred_at ?? '').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </p>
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

              {/* Amount */}
              <div>
                <FieldLabel>Amount (KES) *</FieldLabel>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  autoFocus
                  className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                />
              </div>

              {/* Status */}
              <div>
                <FieldLabel>Status</FieldLabel>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTxStatus('paid')}
                    className={cn(
                      'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors',
                      txStatus === 'paid'
                        ? 'bg-green-600 border-green-600 text-white'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-green-300 hover:text-green-700',
                    )}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxStatus('pending')}
                    className={cn(
                      'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors',
                      txStatus === 'pending'
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-amber-300 hover:text-amber-700',
                    )}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    Pending
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxStatus('voided')}
                    className={cn(
                      'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors',
                      txStatus === 'voided'
                        ? 'bg-stone-500 border-stone-500 text-white'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-stone-400 hover:text-stone-700',
                    )}
                  >
                    Void
                  </button>
                </div>
              </div>

              {/* Counterparty */}
              <div>
                <FieldLabel>Counterparty</FieldLabel>
                <input
                  type="text"
                  value={counterparty}
                  onChange={e => setCounterparty(e.target.value)}
                  placeholder="Person, merchant, employer…"
                  className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
                />
              </div>

              {/* Counterparty contact */}
              <div>
                <FieldLabel>Counterparty contact</FieldLabel>
                <ContactPicker
                  contacts={allContacts as ApiContact[]}
                  selectedId={counterpartyContactId}
                  onChange={setCounterpartyContactId}
                />
              </div>

              {/* Envelope (spend only) */}
              {transaction?.direction === 'out' && (
                <div>
                  <FieldLabel>Envelope</FieldLabel>
                  <EnvelopePicker
                    envelopes={cycleEnvelopes}
                    selectedId={envelopeId}
                    onChange={setEnvelopeId}
                  />
                </div>
              )}

              {/* Note (read-only) */}
              {transaction?.note && (
                <div>
                  <FieldLabel>Note</FieldLabel>
                  <p className="text-sm text-stone-600 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2">
                    {transaction.note}
                  </p>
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

import type { CapturePreview, ConfirmPayload, DebtStub } from '@/api/finance.api';
import { useEffect, useState } from 'react';

import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';
import { financeApi } from '@/api/finance.api';
import { getPeopleList } from '@/api/people.api';
import { useQuery } from '@tanstack/react-query';

const DEBT_KIND_LABELS: Record<string, string> = {
  revolving: 'Revolving / Credit Card',
  mobile: 'Mobile Loan (Tala, Fuliza...)',
  family: 'Family loan',
  friends: 'Friends loan',
  bank_term: 'Bank Term Loan',
};

const PAYMENT_METHODS = ['mpesa', 'card', 'credit_card', 'cash', 'bank_transfer', 'unknown'];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-stone-400" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
        {label}
      </p>
      {children}
    </div>
  );
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    />
  );
}

function Select({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    >
      {children}
    </select>
  );
}

interface ContactRow {
  id: string;
  full_name: string;
  handle?: string;
}

function ContactPicker({ contacts, value, onChange }: { contacts: ContactRow[]; value: string | null; onChange: (id: string | null) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selected = contacts.find(c => c.id === value);
  const filtered = query
    ? contacts.filter(c =>
        c.full_name.toLowerCase().includes(query.toLowerCase()) ||
        (c.handle ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : contacts;

  function pick(id: string | null) {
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
        className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      />
      {value !== null && !open && (
        <button
          type="button"
          onClick={() => pick(null)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs px-1"
        >
          x
        </button>
      )}
      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-stone-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
          <button type="button" onMouseDown={() => pick(null)} className="w-full text-left px-3 py-2 text-xs text-stone-400 hover:bg-stone-50">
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

interface Props {
  preview: CapturePreview | null;
  open: boolean;
  onClose: () => void;
  onConfirm: (payload: ConfirmPayload) => void;
  confirming: boolean;
}

export function FinanceCapturePreviewSheet({ preview, open, onClose, onConfirm, confirming }: Props) {
  const { data: cycle } = useQuery({ queryKey: ['finance', 'cycle'], queryFn: financeApi.getCurrentCycle });
  const { data: settings } = useQuery({ queryKey: ['finance', 'settings'], queryFn: financeApi.getSettings, staleTime: 60_000 });
  const { data: contacts = [] } = useQuery({ queryKey: ['people', 'contacts'], queryFn: getPeopleList, staleTime: 120_000 });

  // --- Editable transaction fields ---
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<'in' | 'out'>('out');
  const [counterparty, setCounterparty] = useState('');
  const [counterpartyContactId, setCounterpartyContactId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('unknown');
  const [envelopeId, setEnvelopeId] = useState<number | null>(null);

  // --- Debt fields ---
  const [debtId, setDebtId] = useState<number | null>(null);
  const [newDebtName, setNewDebtName] = useState('');
  const [newDebtKind, setNewDebtKind] = useState('mobile');
  const [skipDebt, setSkipDebt] = useState(false);

  // --- Prespent fields ---
  const [prespentNote, setPrespentNote] = useState('');
  const [prespentAmount, setPrespentAmount] = useState('');

  useEffect(() => {
    if (!preview) return;
    if (preview.transaction) {
      const tx = preview.transaction;
      setAmount(tx.amount_kes);
      setDirection(tx.direction);
      setCounterparty(tx.counterparty);
      setCounterpartyContactId(tx.counterparty_contact ?? null);
      setNote(tx.note);
      const rawMethod = tx.payment_method ?? 'unknown';
      setPaymentMethod(
        rawMethod === 'unknown' && settings?.default_payment_method
          ? settings.default_payment_method
          : rawMethod
      );
      setEnvelopeId(tx.envelope ?? null);
      setDebtId(tx.debt ?? preview.resolved_debt?.id ?? null);
    }
    if (preview.prespent) {
      setPrespentAmount(preview.prespent.amount_kes);
      setPrespentNote(preview.prespent.note);
    }
    if (preview.new_debt) {
      setNewDebtName(preview.new_debt.name);
      setNewDebtKind(preview.new_debt.kind);
    }
    setSkipDebt(false);
  }, [preview, settings?.default_payment_method]);

  if (!preview) return null;

  const envelopes = cycle?.envelopes ?? [];

  const handleConfirm = () => {
    if (!preview) return;

    if (preview.is_prespent && preview.prespent) {
      onConfirm({
        raw: preview.raw,
        is_prespent: true,
        confidence: preview.confidence,
        trigger_kinds: preview.trigger_kinds,
        prespent: { ...preview.prespent, amount_kes: prespentAmount, note: prespentNote },
      });
      return;
    }

    if (!preview.transaction) return;

    const tx = {
      ...preview.transaction,
      amount_kes: amount,
      direction,
      counterparty,
      counterparty_contact: counterpartyContactId,
      note,
      payment_method: paymentMethod,
      envelope: envelopeId,
      debt: preview.debt_action === 'repayment' ? (debtId ?? undefined) : undefined,
    } as ConfirmPayload['transaction'];

    const payload: ConfirmPayload = {
      raw: preview.raw,
      is_prespent: false,
      confidence: preview.confidence,
      trigger_kinds: preview.trigger_kinds,
      transaction: tx,
      mood: preview.mood,
    };

    if (preview.debt_action === 'new_debt' && !skipDebt) {
      payload.create_debt = { name: newDebtName, kind: newDebtKind };
    } else {
      payload.create_debt = null;
    }

    onConfirm(payload);
  };

  const footer = (
    <div className="flex w-full items-center gap-3">
      <button
        type="button"
        onClick={onClose}
        disabled={confirming}
        className="flex-1 rounded-lg border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-50 disabled:opacity-50"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleConfirm}
        disabled={confirming}
        className="flex-1 rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      >
        {confirming ? 'Saving...' : 'Confirm'}
      </button>
    </div>
  );

  return (
    <ResponsiveOverlayPanel
      open={open}
      onClose={onClose}
      title="Review capture"
      description="Adam's interpretation. Adjust if needed, then confirm."
      footer={footer}
    >
      <div className="space-y-4">
        {/* Warnings */}
        {preview.warnings.length > 0 && (
          <div className="space-y-1.5">
            {preview.warnings.map((w, i) => (
              <div key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                {w}
              </div>
            ))}
          </div>
        )}

        {/* Prespent path */}
        {preview.is_prespent && preview.prespent && (
          <>
            <Field label="Amount (KES)">
              <TextInput value={prespentAmount} onChange={setPrespentAmount} />
            </Field>
            <Field label="Promised to">
              <p className="text-sm text-stone-700" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                {preview.prespent.promised_to_label || 'Unknown'}
              </p>
            </Field>
            <Field label="Note">
              <TextInput value={prespentNote} onChange={setPrespentNote} />
            </Field>
          </>
        )}

        {/* Transaction path */}
        {!preview.is_prespent && preview.transaction && (
          <>
            {/* Amount + direction on one row */}
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Field label="Amount (KES)">
                  <TextInput value={amount} onChange={setAmount} />
                </Field>
              </div>
              <div className="shrink-0">
                <div className="flex overflow-hidden rounded-lg border border-stone-200">
                  {(['out', 'in'] as const).map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDirection(d)}
                      className={`px-3 py-1.5 text-xs font-bold transition-colors ${
                        direction === d ? 'bg-[#EA580C] text-white' : 'bg-white text-stone-500 hover:bg-stone-50'
                      }`}
                      style={{ fontFamily: 'Inter, ui-sans-serif' }}
                    >
                      {d === 'out' ? 'Out' : 'In'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <Field label="Counterparty">
              <TextInput value={counterparty} onChange={setCounterparty} placeholder="Person or merchant" />
            </Field>

            <Field label="Counterparty contact">
              <ContactPicker
                contacts={contacts as ContactRow[]}
                value={counterpartyContactId}
                onChange={setCounterpartyContactId}
              />
            </Field>

            <Field label="Note">
              <TextInput value={note} onChange={setNote} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Payment method">
                <Select value={paymentMethod} onChange={setPaymentMethod}>
                  {PAYMENT_METHODS.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Envelope">
                <Select value={String(envelopeId ?? '')} onChange={v => setEnvelopeId(v ? Number(v) : null)}>
                  <option value="">None</option>
                  {envelopes.map(e => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </Select>
              </Field>
            </div>

            {/* Debt section */}
            {preview.debt_action === 'new_debt' && (
              <div className="rounded-lg border border-stone-100 bg-stone-50 p-3 space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                  Also creating debt record
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Name">
                    <TextInput value={newDebtName} onChange={setNewDebtName} placeholder="e.g. KCB Loan" />
                  </Field>
                  <Field label="Kind">
                    <Select value={newDebtKind} onChange={setNewDebtKind}>
                      {Object.entries(DEBT_KIND_LABELS).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <label className="flex items-center gap-2 cursor-pointer" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                  <input
                    type="checkbox"
                    checked={skipDebt}
                    onChange={e => setSkipDebt(e.target.checked)}
                    className="rounded border-stone-300 accent-orange-600"
                  />
                  <span className="text-xs text-stone-500">Skip - don't create a debt record</span>
                </label>
              </div>
            )}

            {preview.debt_action === 'repayment' && preview.all_debts.length > 0 && (
              <div className="rounded-lg border border-stone-100 bg-stone-50 p-3 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                  Repaying debt
                </p>
                <Select value={String(debtId ?? '')} onChange={v => setDebtId(v ? Number(v) : null)}>
                  <option value="">None - don't link to a debt</option>
                  {preview.all_debts.map((d: DebtStub) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({Number(d.current_balance_kes).toLocaleString()} KES remaining)
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </>
        )}
      </div>
    </ResponsiveOverlayPanel>
  );
}

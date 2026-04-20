import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { financeApi, type InterContextTransferKind } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';
import { FieldLabel, GhostButton, SelectInput, TextAreaInput, TextInput } from './settings/_atoms';

interface InterContextTransferPanelProps {
  open: boolean;
  onClose: () => void;
}

const BASE_FORM = {
  transfer_kind: 'loan' as InterContextTransferKind,
  amount_kes: '',
  from_context: '',
  to_context: '',
  occurred_at: new Date().toISOString().slice(0, 16),
  reason: '',
  expected_return_on: '',
  settles_transfer: '',
};

export function InterContextTransferPanel({ open, onClose }: InterContextTransferPanelProps) {
  const qc = useQueryClient();
  const [form, setForm] = useState(BASE_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setForm(BASE_FORM);
      setError('');
    }
  }, [open]);

  const { data: contexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: open,
    staleTime: 300_000,
  });

  const { data: transfers = [] } = useQuery({
    queryKey: ['finance', 'transfers'],
    queryFn: financeApi.getTransfers,
    enabled: open,
    staleTime: 30_000,
  });

  const openLoans = useMemo(
    () => transfers.filter(t => t.transfer_kind === 'loan' && parseFloat(t.outstanding_amount_kes) > 0),
    [transfers]
  );

  const settlementOptions = useMemo(() => {
    return openLoans.filter(loan => {
      if (form.from_context && String(loan.to_context) !== form.from_context) return false;
      if (form.to_context && String(loan.from_context) !== form.to_context) return false;
      return true;
    });
  }, [openLoans, form.from_context, form.to_context]);

  const selectedSettlementLoan = useMemo(
    () => openLoans.find(loan => String(loan.id) === form.settles_transfer) ?? null,
    [openLoans, form.settles_transfer]
  );

  const set = <K extends keyof typeof BASE_FORM>(field: K, value: (typeof BASE_FORM)[K]) =>
    setForm(f => ({ ...f, [field]: value }));

  useEffect(() => {
    if (form.transfer_kind === 'loan') {
      if (form.settles_transfer) set('settles_transfer', '');
      return;
    }

    if (!form.settles_transfer) return;
    const loan = openLoans.find(item => String(item.id) === form.settles_transfer);
    if (!loan) return;
    setForm(f => ({
      ...f,
      from_context: String(loan.to_context),
      to_context: String(loan.from_context),
      expected_return_on: '',
    }));
  }, [form.transfer_kind, form.settles_transfer, openLoans]);

  const mutation = useMutation({
    mutationFn: () =>
      financeApi.createTransfer({
        transfer_kind: form.transfer_kind,
        amount_kes: form.amount_kes,
        from_context: Number(form.from_context),
        to_context: Number(form.to_context),
        occurred_at: form.occurred_at,
        reason: form.reason.trim(),
        expected_return_on: form.transfer_kind === 'loan' && form.expected_return_on ? form.expected_return_on : null,
        settles_transfer: form.transfer_kind === 'repayment' && form.settles_transfer ? Number(form.settles_transfer) : null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance'] });
      onClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not save transfer. Try again.');
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseFloat(form.amount_kes);
    if (!form.from_context || !form.to_context) {
      setError('Choose both contexts.');
      return;
    }
    if (form.from_context === form.to_context) {
      setError('From and to contexts must be different.');
      return;
    }
    if (!form.amount_kes || isNaN(amount) || amount <= 0) {
      setError('Amount must be a positive number.');
      return;
    }
    if (!form.reason.trim()) {
      setError('Reason is required.');
      return;
    }
    if (form.transfer_kind === 'repayment' && !form.settles_transfer) {
      setError('Pick the loan this repayment settles.');
      return;
    }
    if (form.transfer_kind === 'repayment' && selectedSettlementLoan) {
      const outstanding = parseFloat(selectedSettlementLoan.outstanding_amount_kes);
      if (amount > outstanding) {
        setError(`Repayment cannot exceed the outstanding balance of ${outstanding.toLocaleString()} KES.`);
        return;
      }
    }
    setError('');
    mutation.mutate();
  }

  function contextLabel(id: number): string {
    return contexts.find(ctx => ctx.id === id)?.name ?? `Context ${id}`;
  }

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
            onClick={onClose}
          />

          <motion.div
            className="fixed right-0 top-0 bottom-0 z-50 w-[420px] bg-white shadow-xl flex flex-col"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <div className="flex items-center justify-between px-6 py-5 border-b border-stone-100 flex-shrink-0">
              <div>
                <p className="text-sm font-bold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
                  Add Inter-Context Transfer
                </p>
                <p className="text-xs text-stone-400 mt-0.5">
                  Record a loan between contexts or the repayment that settles it.
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-1 -mr-1 text-stone-400 hover:text-stone-700 transition-colors"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form id="inter-context-transfer-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div>
                <FieldLabel>Flow</FieldLabel>
                <SelectInput value={form.transfer_kind} onChange={v => set('transfer_kind', v as InterContextTransferKind)}>
                  <option value="loan">Loan out</option>
                  <option value="repayment">Repayment in</option>
                </SelectInput>
              </div>

              {form.transfer_kind === 'repayment' && (
                <div>
                  <FieldLabel hint="Pick the original loan so the outstanding balance can reduce correctly.">Settles loan</FieldLabel>
                  <SelectInput value={form.settles_transfer} onChange={v => set('settles_transfer', v)}>
                    <option value="">Select open loan</option>
                    {settlementOptions.map(loan => (
                      <option key={loan.id} value={loan.id}>
                        {contextLabel(loan.from_context)} → {contextLabel(loan.to_context)} · {parseFloat(loan.outstanding_amount_kes).toLocaleString()} KES outstanding
                      </option>
                    ))}
                  </SelectInput>
                </div>
              )}

              <div>
                <FieldLabel hint={form.transfer_kind === 'repayment' && selectedSettlementLoan ? `Max ${parseFloat(selectedSettlementLoan.outstanding_amount_kes).toLocaleString()} KES for this repayment.` : undefined}>
                  Amount (KES)
                </FieldLabel>
                <TextInput
                  value={form.amount_kes}
                  onChange={v => {
                    if (form.transfer_kind === 'repayment' && selectedSettlementLoan) {
                      const outstanding = parseFloat(selectedSettlementLoan.outstanding_amount_kes);
                      const nextAmount = parseFloat(v);
                      if (!isNaN(nextAmount) && nextAmount > outstanding) {
                        set('amount_kes', selectedSettlementLoan.outstanding_amount_kes);
                        setError(`Repayment cannot exceed the outstanding balance of ${outstanding.toLocaleString()} KES.`);
                        return;
                      }
                    }
                    set('amount_kes', v);
                    if (error) setError('');
                  }}
                  type="number"
                  placeholder="11600"
                />
              </div>

              <div>
                <FieldLabel>Context from</FieldLabel>
                <SelectInput value={form.from_context} onChange={v => set('from_context', v)}>
                  <option value="">Select source context</option>
                  {contexts.map(ctx => (
                    <option key={ctx.id} value={ctx.id}>
                      {ctx.name}
                    </option>
                  ))}
                </SelectInput>
              </div>

              <div>
                <FieldLabel>Context to</FieldLabel>
                <SelectInput value={form.to_context} onChange={v => set('to_context', v)}>
                  <option value="">Select destination context</option>
                  {contexts.map(ctx => (
                    <option key={ctx.id} value={ctx.id}>
                      {ctx.name}
                    </option>
                  ))}
                </SelectInput>
              </div>

              <div>
                <FieldLabel>Occurred at</FieldLabel>
                <TextInput value={form.occurred_at} onChange={v => set('occurred_at', v)} type="datetime-local" />
              </div>

              {form.transfer_kind === 'loan' && (
                <div>
                  <FieldLabel hint="Optional. Leave blank if the return date is unknown.">Expected return on</FieldLabel>
                  <TextInput value={form.expected_return_on} onChange={v => set('expected_return_on', v)} type="date" />
                </div>
              )}

              <div>
                <FieldLabel>Reason</FieldLabel>
                <TextAreaInput
                  value={form.reason}
                  onChange={v => set('reason', v)}
                  rows={3}
                  placeholder="Loaned Precision Drones 11,600 today"
                />
              </div>
            </form>

            <div className="px-6 py-4 border-t border-stone-100 flex-shrink-0 flex items-center justify-between gap-3">
              {error && <p className="text-xs text-red-500 flex-1">{error}</p>}
              {!error && <div className="flex-1" />}
              <GhostButton onClick={onClose} disabled={mutation.isPending}>Cancel</GhostButton>
              <button
                type="submit"
                form="inter-context-transfer-form"
                disabled={mutation.isPending}
                className="px-4 py-2 text-sm font-bold text-white bg-[#EA580C] rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50"
                style={{ fontFamily: 'Inter, ui-sans-serif' }}
              >
                {mutation.isPending ? 'Saving…' : 'Save transfer'}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { financeApi, type InterContextTransferKind } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';
import { FieldLabel, GhostButton, SelectInput, TextAreaInput, TextInput } from './settings/_atoms';
import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';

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
    <ResponsiveOverlayPanel
      open={open}
      onClose={onClose}
      title="Add Inter-Context Transfer"
      description="Record a loan between contexts or the repayment that settles it."
      desktopWidthClassName="sm:max-w-[420px]"
      bodyClassName="p-0"
      footer={
        <div className="flex items-center justify-between gap-3">
          {error && <p className="flex-1 text-xs text-red-500">{error}</p>}
          {!error && <div className="flex-1" />}
          <GhostButton onClick={onClose} disabled={mutation.isPending}>Cancel</GhostButton>
          <button
            type="submit"
            form="inter-context-transfer-form"
            disabled={mutation.isPending}
            className="rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {mutation.isPending ? 'Saving…' : 'Save transfer'}
          </button>
        </div>
      }
    >
      <form id="inter-context-transfer-form" onSubmit={handleSubmit} className="space-y-5 px-4 py-4 sm:px-6 sm:py-5">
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
    </ResponsiveOverlayPanel>
  );
}

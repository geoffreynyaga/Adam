import { FieldLabel, PrimaryButton } from './_atoms';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { financeApi } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  mpesa: 'M-Pesa',
  card: 'Card',
  credit_card: 'Credit card',
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  unknown: 'Unknown',
};

export function GeneralTab() {
  const qc = useQueryClient();
  const [defaultContext, setDefaultContext] = useState<number | null>(null);
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState('');
  const [savedContext, setSavedContext] = useState(false);
  const [savedPayment, setSavedPayment] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['finance', 'settings'],
    queryFn: financeApi.getSettings,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const { data: cycle } = useQuery({
    queryKey: ['finance', 'cycle'],
    queryFn: financeApi.getCurrentCycle,
  });

  useEffect(() => {
    if (settings !== undefined) {
      setDefaultContext(settings.default_context);
      setDefaultPaymentMethod(settings.default_payment_method ?? '');
    }
  }, [settings?.default_context, settings?.default_payment_method]);

  const saveContext = useMutation({
    mutationFn: (contextId: number | null) =>
      financeApi.updateSettings({ default_context: contextId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'settings'] });
      setSavedContext(true);
      setTimeout(() => setSavedContext(false), 2000);
    },
  });

  const savePaymentMethod = useMutation({
    mutationFn: (method: string) =>
      financeApi.updateSettings({ default_payment_method: method }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'settings'] });
      setSavedPayment(true);
      setTimeout(() => setSavedPayment(false), 2000);
    },
  });

  const closeCycle = useMutation({
    mutationFn: financeApi.closeCycle,
    onSuccess: () => {
      setConfirmClose(false);
      qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
      qc.invalidateQueries({ queryKey: ['finance', 'transactions'] });
      qc.invalidateQueries({ queryKey: ['finance', 'runway'] });
      qc.invalidateQueries({ queryKey: ['finance', 'envelopes'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <FieldLabel hint="When no @mention or context pill signals a specific job context, this is the fallback for all finance captures. Personal is a safe default.">
          Default job context for finance
        </FieldLabel>
        <div className="flex items-center gap-2 mt-1">
          <select
            value={String(defaultContext ?? '')}
            onChange={e => setDefaultContext(e.target.value ? Number(e.target.value) : null)}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            <option value="">Personal (system fallback)</option>
            {(jobContexts as { id: number; name: string; slug: string }[]).map(ctx => (
              <option key={ctx.id} value={ctx.id}>
                {ctx.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => saveContext.mutate(defaultContext)}
            disabled={saveContext.isPending}
            className="shrink-0 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {saveContext.isPending ? 'Saving...' : savedContext ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>

      <div>
        <FieldLabel hint="Pre-selected in the capture preview sheet and the manual transaction form. Adam may override this if the note signals a different method.">
          Default payment method
        </FieldLabel>
        <div className="flex items-center gap-2 mt-1">
          <select
            value={defaultPaymentMethod}
            onChange={e => setDefaultPaymentMethod(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            <option value="">No preference</option>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => savePaymentMethod.mutate(defaultPaymentMethod)}
            disabled={savePaymentMethod.isPending}
            className="shrink-0 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {savePaymentMethod.isPending ? 'Saving...' : savedPayment ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>

      <div className="pt-5 border-t border-stone-100">
        <FieldLabel>
          Paycheck cycle
        </FieldLabel>

        <div
          className="px-4 py-3 space-y-1 border rounded-lg border-stone-200 bg-stone-50"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
      
          {cycle && (
            <>
              <p className="mt-3 text-xs font-semibold tracking-widest uppercase text-stone-400">Current cycle</p>
              <p className="text-sm text-stone-700">
                {formatDate(cycle.cycle_start_date)} &rarr; {formatDate(cycle.cycle_end_date)}
              </p>
              <p className="text-xs text-stone-500">
                Day {cycle.day_of_cycle} &bull; status: {cycle.status}
              </p>
            </>
          )}
        </div>

        {cycle?.status === 'open' && (
          <div className="mt-4">
            <FieldLabel hint="Use this if salary arrived early or late and you want to start a fresh cycle now. The current cycle is closed and a new one opens immediately with envelopes seeded from your commitments.">
              Close cycle early
            </FieldLabel>

            {!confirmClose ? (
              <button
                type="button"
                onClick={() => setConfirmClose(true)}
                className="px-4 py-2 text-sm font-bold text-red-700 transition-colors border border-red-200 rounded-lg hover:bg-red-50"
                style={{ fontFamily: 'Inter, ui-sans-serif' }}
              >
                Close cycle and open next
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <PrimaryButton
                  onClick={() => closeCycle.mutate()}
                  disabled={closeCycle.isPending}
                >
                  {closeCycle.isPending ? 'Closing...' : 'Confirm close'}
                </PrimaryButton>
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="text-sm text-stone-500 hover:text-stone-700"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  Cancel
                </button>
              </div>
            )}

            {closeCycle.isError && (
              <p className="mt-2 text-xs text-red-600" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                Could not close cycle. Try again.
              </p>
            )}
          </div>
        )}
      </div>

    
    </div>
  );
}

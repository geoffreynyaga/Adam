import { useState } from 'react';
import { financeApi } from '@/api/finance.api';
import { FinanceCaptureInput, type FinanceCapturePayload } from './FinanceCaptureInput';

interface TransactionQuickAddProps {
  cycleId: number;
  onCreated: () => void;
}
export function TransactionQuickAdd({ cycleId, onCreated }: TransactionQuickAddProps) {
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const handleCapture = async ({ raw, meta }: FinanceCapturePayload) => {
    setProcessing(true);
    setFeedback(null);
    try {
      const result = await financeApi.captureTransaction(raw, meta.contextHint ?? '', cycleId);

      onCreated();
      if (result.capture_type === 'prespent' && result.prespent) {
        setFeedback({
          tone: 'success',
          message: `Saved ${Number(result.prespent.amount_kes).toLocaleString()} KES as a promise${result.prespent.promised_to_label ? ` for ${result.prespent.promised_to_label}` : ''}.`,
        });
      } else if (result.transaction) {
        setFeedback({
          tone: 'success',
          message: `Logged ${Number(result.transaction.amount_kes).toLocaleString()} KES${result.transaction.counterparty ? ` for ${result.transaction.counterparty}` : ''}.`,
        });
      } else {
        setFeedback({
          tone: 'success',
          message: 'Saved the finance capture.',
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not log that transaction.';
      setFeedback({ tone: 'error', message });
      throw error;
    } finally {
      setProcessing(false);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 md:p-5">
      <div className="flex items-center gap-3">
        <span className="h-px w-3 bg-[#EA580C]" />
        <div>
          <h2 className="text-sm font-semibold text-stone-900">Quick capture</h2>
          <p className="text-xs text-stone-500">
            Log one spend or income line at a time.
          </p>
        </div>
      </div>

      <FinanceCaptureInput onCapture={handleCapture} />

      <div className="text-xs text-stone-500">
        <p>Examples: "spent 1200 groceries mpesa", "pay rent 50k by Friday", "received 20k salary", "promised my friend 10k and I was drunk".</p>
      </div>

      {processing && <p className="text-xs text-stone-500">Saving finance capture…</p>}
      {feedback && (
        <p className={`text-sm ${feedback.tone === 'error' ? 'text-red-600' : 'text-[#EA580C]'}`}>
          {feedback.message}
        </p>
      )}
    </section>
  );
}

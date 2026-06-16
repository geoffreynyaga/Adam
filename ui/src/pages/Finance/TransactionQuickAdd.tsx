import { CaptureOutboxList } from '@/components/capture/CaptureOutboxList';
import { financeApi, type BatchCaptureResult } from '@/api/finance.api';
import { FinanceCaptureInput, type FinanceCapturePayload } from './FinanceCaptureInput';
import {
  CaptureOutboxItem,
  loadCaptureOutbox,
  makeCaptureOutboxId,
  saveCaptureOutbox,
} from '@/lib/captureOutbox';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

const FINANCE_CAPTURE_OUTBOX_KEY = 'adam:finance_capture_outbox';

interface FinanceCaptureOutboxPayload {
  raw: string;
  job_context: string;
  cycle_id: number;
}

function batchSummaryLine(summary: BatchCaptureResult['summary']): string {
  const parts: string[] = [];
  if (summary.saved_count) parts.push(`Saved ${summary.saved_count}.`);
  if (summary.review_count) parts.push(`${summary.review_count} need review.`);
  if (summary.duplicate_count) parts.push(`${summary.duplicate_count} duplicate.`);
  if (summary.failed_count) parts.push(`${summary.failed_count} failed.`);
  return parts.join(' ') || 'Nothing captured.';
}

interface TransactionQuickAddProps {
  cycleId: number;
  onCreated: () => void;
}

export function TransactionQuickAdd({ cycleId, onCreated }: TransactionQuickAddProps) {
  const qc = useQueryClient();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [captureOutbox, setCaptureOutbox] = useState<
    CaptureOutboxItem<FinanceCaptureOutboxPayload>[]
  >(() => loadCaptureOutbox<FinanceCaptureOutboxPayload>(FINANCE_CAPTURE_OUTBOX_KEY));
  const captureOutboxRef = useRef(captureOutbox);

  const refreshFinance = () => {
    onCreated();
    qc.invalidateQueries({ queryKey: ['finance', 'transactions'] });
    qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
    qc.invalidateQueries({ queryKey: ['finance', 'runway'] });
    qc.invalidateQueries({ queryKey: ['finance', 'capture-review'] });
  };

  function updateCaptureOutbox(items: CaptureOutboxItem<FinanceCaptureOutboxPayload>[]) {
    captureOutboxRef.current = items;
    setCaptureOutbox(items);
    saveCaptureOutbox(FINANCE_CAPTURE_OUTBOX_KEY, items);
  }

  const runCaptureOutboxItem = async (
    item: CaptureOutboxItem<FinanceCaptureOutboxPayload>,
  ) => {
    updateCaptureOutbox(
      captureOutboxRef.current.map(existing =>
        existing.id === item.id ? { ...existing, status: 'processing', error: undefined } : existing,
      ),
    );
    setProcessing(true);
    setError(null);
    setBatchNotice(null);
    try {
      const batch = await financeApi.batchCapture(
        item.payload.raw,
        item.payload.job_context,
        item.payload.cycle_id,
      );
      setBatchNotice(batchSummaryLine(batch.summary));
      refreshFinance();
      updateCaptureOutbox(captureOutboxRef.current.filter(existing => existing.id !== item.id));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not parse that capture.';
      setError(msg);
      updateCaptureOutbox(
        captureOutboxRef.current.map(existing =>
          existing.id === item.id ? { ...existing, status: 'failed', error: msg } : existing,
        ),
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleCapture = async ({ raw, meta }: FinanceCapturePayload) => {
    const item: CaptureOutboxItem<FinanceCaptureOutboxPayload> = {
      id: makeCaptureOutboxId(),
      raw,
      payload: { raw, job_context: meta.contextHint ?? '', cycle_id: cycleId },
      status: 'processing',
      createdAt: new Date().toISOString(),
    };
    updateCaptureOutbox([...captureOutboxRef.current, item]);
    void runCaptureOutboxItem(item);
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-3 px-1">
        <span className="h-px w-3 bg-[#EA580C]" />
        <h2 className="text-sm font-semibold text-ink">Capture a money event</h2>
      </div>

      <FinanceCaptureInput onCapture={handleCapture} />

      <CaptureOutboxList
        items={captureOutbox}
        label="Finance capture"
        onRetry={item => void runCaptureOutboxItem(item)}
        onDismiss={id => updateCaptureOutbox(captureOutbox.filter(item => item.id !== id))}
      />

      {processing && (
        <p className="text-xs text-ink-2" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          Saving your capture...
        </p>
      )}
      {error && (
        <p className="text-sm text-red-600" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {error}
        </p>
      )}
      {batchNotice && (
        <p className="text-xs text-ink-2" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {batchNotice}
        </p>
      )}

    </section>
  );
}

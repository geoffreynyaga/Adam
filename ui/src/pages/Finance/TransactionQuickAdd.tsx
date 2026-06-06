import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  financeApi,
  type BatchCaptureResult,
  type CapturePreview,
  type ConfirmPayload,
} from '@/api/finance.api';
import { ApiError } from '@/api/utils';
import { FinanceCaptureInput, type FinanceCapturePayload } from './FinanceCaptureInput';
import { FinanceCapturePreviewSheet } from './FinanceCapturePreviewSheet';

const MULTI_ITEM_ERROR = 'Capture one finance item at a time.';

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
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [preview, setPreview] = useState<CapturePreview | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const refreshFinance = () => {
    onCreated();
    qc.invalidateQueries({ queryKey: ['finance', 'transactions'] });
    qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
    qc.invalidateQueries({ queryKey: ['finance', 'runway'] });
    qc.invalidateQueries({ queryKey: ['finance', 'capture-review'] });
  };

  const handleCapture = async ({ raw, meta }: FinanceCapturePayload) => {
    setPreviewing(true);
    setError(null);
    setBatchNotice(null);
    try {
      const result = await financeApi.previewCapture(raw, meta.contextHint ?? '', cycleId);
      setPreview(result);
      setSheetOpen(true);
    } catch (e) {
      // Multiple money events in one capture: the single-item preview rejects
      // them, so fall back to the batch endpoint. High-confidence items auto
      // save; uncertain ones land in the review queue card below.
      if (e instanceof ApiError && e.status === 422 && e.message === MULTI_ITEM_ERROR) {
        const batch = await financeApi.batchCapture(raw, meta.contextHint ?? '', cycleId);
        setBatchNotice(batchSummaryLine(batch.summary));
        refreshFinance();
        return;
      }
      const msg = e instanceof Error ? e.message : 'Could not parse that capture.';
      setError(msg);
      throw e;
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirm = async (payload: ConfirmPayload) => {
    setConfirming(true);
    setError(null);
    try {
      await financeApi.confirmCapture(payload);
      setSheetOpen(false);
      setPreview(null);
      refreshFinance();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not save that capture.';
      setError(msg);
    } finally {
      setConfirming(false);
    }
  };

  const handleClose = () => {
    if (confirming) return;
    setSheetOpen(false);
    setPreview(null);
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-3 px-1">
        <span className="h-px w-3 bg-[#EA580C]" />
        <h2 className="text-sm font-semibold text-ink">Capture a money event</h2>
      </div>

      <FinanceCaptureInput onCapture={handleCapture} />

      {previewing && (
        <p className="text-xs text-ink-2" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          Reading your capture...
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

      <FinanceCapturePreviewSheet
        preview={preview}
        open={sheetOpen}
        onClose={handleClose}
        onConfirm={handleConfirm}
        confirming={confirming}
      />
    </section>
  );
}

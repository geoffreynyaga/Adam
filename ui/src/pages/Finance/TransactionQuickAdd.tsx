import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { financeApi, type CapturePreview, type ConfirmPayload } from '@/api/finance.api';
import { FinanceCaptureInput, type FinanceCapturePayload } from './FinanceCaptureInput';
import { FinanceCapturePreviewSheet } from './FinanceCapturePreviewSheet';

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

  const handleCapture = async ({ raw, meta }: FinanceCapturePayload) => {
    setPreviewing(true);
    setError(null);
    try {
      const result = await financeApi.previewCapture(raw, meta.contextHint ?? '', cycleId);
      setPreview(result);
      setSheetOpen(true);
    } catch (e) {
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
      onCreated();
      qc.invalidateQueries({ queryKey: ['finance', 'transactions'] });
      qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
      qc.invalidateQueries({ queryKey: ['finance', 'runway'] });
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
        <h2 className="text-sm font-semibold text-stone-900">Capture a money event</h2>
      </div>

      <FinanceCaptureInput onCapture={handleCapture} />

      {previewing && (
        <p className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          Reading your capture...
        </p>
      )}
      {error && (
        <p className="text-sm text-red-600" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {error}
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

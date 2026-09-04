import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ConfirmPayload, FinanceCaptureReviewItem } from '@/api/finance.api';
import { financeApi } from '@/api/finance.api';

import { FinanceCapturePreviewSheet } from './FinanceCapturePreviewSheet';

const REASON_LABELS: Record<string, string> = {
  low_confidence: 'Low confidence',
  validation_error: 'Validation error',
  possible_duplicate: 'Possible duplicate',
  missing_required_field: 'Missing field',
  bulk_review: 'Bulk review',
};

interface Props {
  items: FinanceCaptureReviewItem[];
  onChanged: () => void;
}

export function CaptureReviewQueue({ items, onChanged }: Props) {
  const qc = useQueryClient();
  const [activeItem, setActiveItem] = useState<FinanceCaptureReviewItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [discarding, setDiscarding] = useState<number | null>(null);

  const pending = items.filter((i) => i.status === 'pending');
  if (pending.length === 0) return null;

  const preview = activeItem?.proposed_payload?.preview ?? null;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['finance', 'capture-review'] });
    qc.invalidateQueries({ queryKey: ['finance', 'transactions'] });
    qc.invalidateQueries({ queryKey: ['finance', 'cycle'] });
    qc.invalidateQueries({ queryKey: ['finance', 'runway'] });
    onChanged();
  };

  const handleOpen = (item: FinanceCaptureReviewItem) => {
    setActiveItem(item);
    setSheetOpen(true);
  };

  const handleConfirm = async (payload: ConfirmPayload) => {
    if (!activeItem) return;
    setConfirming(true);
    try {
      await financeApi.confirmCaptureReview(activeItem.id, payload);
      setSheetOpen(false);
      setActiveItem(null);
      invalidate();
    } finally {
      setConfirming(false);
    }
  };

  const handleDiscard = async (id: number) => {
    setDiscarding(id);
    try {
      await financeApi.discardCaptureReview(id);
      invalidate();
    } finally {
      setDiscarding(null);
    }
  };

  return (
    <>
      <section>
        <div className="flex items-center gap-3 mb-3 px-1">
          <span className="h-px w-3 bg-amber-500" />
          <div className="flex items-center gap-2">
            <h2
              className="text-[15px] font-semibold tracking-[-0.005em] text-ink"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
            >
              Needs review
            </h2>
            <span
              className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
            >
              {pending.length}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          {pending.map((item) => {
            const hasPreview = !!item.proposed_payload?.preview;
            const isDiscarding = discarding === item.id;
            return (
              <div key={item.id} className="card-frost flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-sm font-medium text-ink"
                    style={{ fontFamily: 'Inter, ui-sans-serif' }}
                  >
                    {item.item_text || 'Unknown item'}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-600">
                      {REASON_LABELS[item.reason] ?? item.reason}
                    </span>
                    <span
                      className="text-[11px] text-mute"
                      style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
                    >
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {hasPreview && (
                    <button
                      onClick={() => handleOpen(item)}
                      className="rounded-md border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:bg-surface"
                      style={{ fontFamily: 'Inter, ui-sans-serif' }}
                    >
                      Review
                    </button>
                  )}
                  <button
                    onClick={() => handleDiscard(item.id)}
                    disabled={isDiscarding}
                    className="rounded-md px-3 py-1.5 text-xs font-medium text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    style={{ fontFamily: 'Inter, ui-sans-serif' }}
                  >
                    {isDiscarding ? 'Discarding...' : 'Discard'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <FinanceCapturePreviewSheet
        preview={preview}
        open={sheetOpen}
        onClose={() => {
          if (!confirming) {
            setSheetOpen(false);
            setActiveItem(null);
          }
        }}
        onConfirm={handleConfirm}
        confirming={confirming}
      />
    </>
  );
}

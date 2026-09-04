import type { InterContextTransfer } from '@/api/finance.api';
import type { JobContextSetting } from '@/types';

interface InterContextTransferListProps {
  transfers: InterContextTransfer[];
  contexts: JobContextSetting[];
}

function contextName(contexts: JobContextSetting[], id: number): string {
  return contexts.find(ctx => ctx.id === id)?.name ?? `Context ${id}`;
}

export function InterContextTransferList({ transfers, contexts }: InterContextTransferListProps) {
  const openLoans = transfers.filter(
    transfer => transfer.transfer_kind === 'loan' && parseFloat(transfer.outstanding_amount_kes) > 0
  );

  if (openLoans.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {openLoans.map(transfer => (
        <div key={transfer.id} className="rounded-lg border border-ink/15 bg-surface px-4 py-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink">
                {contextName(contexts, transfer.from_context)} → {contextName(contexts, transfer.to_context)}
              </p>
              <p className="mt-1 text-xs text-ink-2">{transfer.reason}</p>
              <p className="mt-1 text-[11px] text-mute">
                Sent {new Date(transfer.occurred_at).toLocaleDateString()}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-mute">Outstanding</p>
              <p className="text-sm font-semibold text-ink">
                {parseFloat(transfer.outstanding_amount_kes).toLocaleString()} KES
              </p>
              <p className="mt-1 text-[11px] text-mute">
                of {parseFloat(transfer.amount_kes).toLocaleString()} KES
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

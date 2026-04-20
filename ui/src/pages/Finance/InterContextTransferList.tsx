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
        <div key={transfer.id} className="rounded-lg border border-stone-200 bg-white px-4 py-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-stone-900">
                {contextName(contexts, transfer.from_context)} → {contextName(contexts, transfer.to_context)}
              </p>
              <p className="mt-1 text-xs text-stone-500">{transfer.reason}</p>
              <p className="mt-1 text-[11px] text-stone-400">
                Sent {new Date(transfer.occurred_at).toLocaleDateString()}
                {transfer.expected_return_on ? ` · expected back ${new Date(transfer.expected_return_on).toLocaleDateString()}` : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-stone-400">Outstanding</p>
              <p className="text-sm font-semibold text-stone-900">
                {parseFloat(transfer.outstanding_amount_kes).toLocaleString()} KES
              </p>
              <p className="mt-1 text-[11px] text-stone-400">
                of {parseFloat(transfer.amount_kes).toLocaleString()} KES
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

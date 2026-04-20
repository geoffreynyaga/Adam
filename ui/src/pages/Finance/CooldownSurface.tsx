import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { PreSpentItem } from '@/api/finance.api';
import { financeApi } from '@/api/finance.api';
import { useState } from 'react';

interface CooldownSurfaceProps {
  items: PreSpentItem[];
}

function isDueToday(item: PreSpentItem): boolean {
  if (!item.cooldown_review_on) return false;
  if (item.cooldown_state !== 'in_review') return false;
  const today = new Date().toISOString().slice(0, 10);
  return item.cooldown_review_on <= today;
}

export function CooldownSurface({ items }: CooldownSurfaceProps) {
  const due = items;
  if (due.length === 0) return null;

  return (
    <section className="px-5 py-5 bg-white border rounded-xl border-stone-200">
      <div className="flex items-center gap-3 mb-3">
        <span className="h-px w-3 bg-[#EA580C]" />
        <div className="flex items-baseline justify-between flex-1">
          <h2 className="text-sm font-semibold text-stone-900">
            Sober review {due.length > 1 ? `(${due.length})` : ''}
          </h2>
          <p className="text-xs text-stone-500">7 days have passed. Honour or cancel.</p>
        </div>
      </div>
      <div className="space-y-2">
        {due.map(item => (
          <CooldownRow key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}

function CooldownRow({ item }: { item: PreSpentItem }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);

  const honour = useMutation({
    mutationFn: () => financeApi.honourPreSpent(item.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance'] }),
  });

  const cancel = useMutation({
    mutationFn: (mode: 'soft' | 'hard') => financeApi.cancelPreSpent(item.id, mode),
    onSuccess: (resp: any) => {
      if (resp?.draft_message) setDraft(resp.draft_message);
      qc.invalidateQueries({ queryKey: ['finance'] });
    },
  });

  const promisedDate = new Date(item.promised_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  const amount = parseFloat(item.amount_kes).toLocaleString();
  const label = item.promised_to_label || 'someone';

  return (
    <div className="p-3 border rounded border-stone-200">
      <p className="text-sm text-stone-800">
        <span className="font-medium">{amount} KES</span>{' '}
        promised to <span className="font-medium">{label}</span>
        <span className="text-stone-400"> on {promisedDate}</span>
      </p>
      {item.note && <p className="mt-1 text-xs text-stone-500">{item.note}</p>}

      <div className="flex gap-2 mt-3">
        <button
          onClick={() => honour.mutate()}
          disabled={honour.isPending || cancel.isPending}
          className="px-3 py-1 text-sm text-white rounded bg-stone-900 hover:bg-stone-700 disabled:opacity-50"
        >
          Honour
        </button>
        <button
          onClick={() => cancel.mutate('soft')}
          disabled={honour.isPending || cancel.isPending}
          className="px-3 py-1 text-sm border rounded text-stone-600 border-stone-300 hover:bg-stone-50 disabled:opacity-50"
        >
          Cancel (draft message)
        </button>
        <button
          onClick={() => cancel.mutate('hard')}
          disabled={honour.isPending || cancel.isPending}
          className="px-2 py-1 text-sm text-stone-400 hover:text-stone-700"
        >
          Cancel silently
        </button>
      </div>

      {draft && (
        <div className="p-3 mt-3 bg-white border rounded border-stone-200">
          <p className="mb-1 text-xs tracking-wide uppercase text-stone-400">
            Draft message (not sent)
          </p>
          <p className="text-sm whitespace-pre-wrap text-stone-700">{draft}</p>
          <button
            onClick={() => navigator.clipboard.writeText(draft)}
            className="mt-2 text-xs text-stone-500 hover:text-stone-800"
          >
            Copy
          </button>
        </div>
      )}
    </div>
  );
}

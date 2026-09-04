import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { PreSpentItem } from '@/api/finance.api';
import { financeApi } from '@/api/finance.api';
import { useState } from 'react';

interface CooldownSurfaceProps {
  items: PreSpentItem[];
}

const ACTIONABLE_STATES = new Set(['in_review', 'not_applicable']);

export function CooldownSurface({ items }: CooldownSurfaceProps) {
  const actionable = items.filter(i => ACTIONABLE_STATES.has(i.cooldown_state));
  if (actionable.length === 0) return null;

  return (
    <section className="bg-surface border border-ink/15 rounded-xl px-4 py-3">
      <div className="flex items-center gap-3 mb-2.5">
        <span className="h-px w-3 bg-[#D83A2E]" />
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Sober review{items.length > 1 ? ` (${items.length})` : ''}
          </h2>
          <p className="text-xs text-mute">7 days have passed. Honour or cancel.</p>
        </div>
      </div>
      <ul className="divide-y divide-stone-100">
        {actionable.map(item => (
          <CooldownRow key={item.id} item={item} />
        ))}
      </ul>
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

  const isPending = honour.isPending || cancel.isPending;

  const promisedDate = new Date(item.promised_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  const amount = parseFloat(item.amount_kes).toLocaleString();
  const label = item.promised_to_label || 'someone';

  return (
    <li className="py-2.5 first:pt-0 last:pb-0">
      <p className="text-sm text-ink leading-snug">
        <span className="font-semibold tabular-nums">{amount} KES</span>
        {' '}to <span className="font-medium">{label}</span>
        <span className="text-mute text-xs"> · {promisedDate}</span>
      </p>
      {item.note && (
        <p className="mt-0.5 text-xs text-ink-2">{item.note}</p>
      )}

      <div className="flex items-center justify-between gap-2 mt-2">
        <button
          onClick={() => honour.mutate()}
          disabled={isPending}
          className="px-3 py-1 text-xs font-medium text-white bg-ink rounded hover:bg-ink-2 disabled:opacity-40"
        >
          Honour
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={() => cancel.mutate('soft')}
            disabled={isPending}
            title="Cancel and draft a message to send"
            className="text-xs text-ink-2 hover:text-ink disabled:opacity-40"
          >
            Draft
          </button>
          <span className="text-mute">·</span>
          <button
            onClick={() => cancel.mutate('hard')}
            disabled={isPending}
            title="Cancel without generating a message"
            className="text-xs text-mute hover:text-ink-2 disabled:opacity-40"
          >
            Silent
          </button>
        </div>
      </div>

      {draft && (
        <div className="mt-3 pt-2.5 border-t border-ink/15">
          <p className="mb-1 text-[10px] uppercase tracking-widest text-mute">Draft — not sent</p>
          <p className="text-xs leading-relaxed whitespace-pre-wrap text-ink-2">{draft}</p>
          <button
            onClick={() => navigator.clipboard.writeText(draft)}
            className="mt-1.5 text-xs text-mute hover:text-ink-2"
          >
            Copy
          </button>
        </div>
      )}
    </li>
  );
}

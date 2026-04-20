import type { Envelope } from '@/api/finance.api';

interface EnvelopeGridProps {
  envelopes: Envelope[];
}

function pct(spent: number, allocated: number): number {
  if (allocated === 0) return 0;
  return Math.min(100, Math.round((spent / allocated) * 100));
}

function EnvelopeCard({ env }: { env: Envelope }) {
  const spent = parseFloat(env.spent_kes);
  const allocated = parseFloat(env.allocated_kes);
  const remaining = parseFloat(env.remaining_kes);
  const used = pct(spent, allocated);
  const low = remaining < 0;
  const warn = !low && used >= 75;
  const telescoping = env.telescoping_notice;

  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2.5">
      <div className="mb-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`truncate text-sm font-medium ${low ? 'text-red-700' : warn ? 'text-[#EA580C]' : 'text-stone-800'}`}>
              {env.name}
            </span>
            {env.is_fixed && (
              <span className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-stone-400">
                fixed
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-stone-400">
            {spent.toLocaleString()} spent · {allocated.toLocaleString()} alloc
          </p>
        </div>
        <span className={`shrink-0 text-[11px] font-medium ${low ? 'text-red-600' : warn ? 'text-[#EA580C]' : 'text-stone-500'}`}>
          {low ? `${Math.abs(remaining).toLocaleString()} over` : `${remaining.toLocaleString()} left`}
        </span>
      </div>

      <div className="h-1 overflow-hidden rounded-full bg-stone-100">
        <div
          className={`h-full rounded-full ${low ? 'bg-red-500' : warn ? 'bg-[#EA580C]' : 'bg-stone-400'}`}
          style={{ width: `${Math.min(100, used)}%` }}
        />
      </div>

      {telescoping && (
        <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
          {telescoping.message}
        </p>
      )}
    </div>
  );
}

export function EnvelopeGrid({ envelopes }: EnvelopeGridProps) {
  if (envelopes.length === 0) {
    return <p className="text-stone-400 text-sm">No envelopes for this cycle.</p>;
  }

  const ordered = [...envelopes].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
      {ordered.map(env => (
        <EnvelopeCard key={env.id} env={env} />
      ))}
    </div>
  );
}

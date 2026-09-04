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
    <div className="rounded-[14px] border border-ink/15 bg-surface px-4 py-3.5">
      <div className="mb-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`truncate text-[14.5px] font-medium tracking-[-0.005em] ${low ? 'text-red-700' : warn ? 'text-[#D83A2E]' : 'text-ink'}`}
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
            >
              {env.name}
            </span>
            {env.is_fixed && (
              <span
                className="rounded-full border border-ink/15 px-2 py-0.5 text-[9.5px] uppercase tracking-[0.08em] text-mute"
                style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
              >
                fixed
              </span>
            )}
          </div>
          <p
            className="mt-1 text-[10.5px] font-medium tracking-[0.04em] text-mute"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
          >
            {spent.toLocaleString()} spent · {allocated.toLocaleString()} alloc
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span
            className={`text-[13px] font-semibold tracking-[0.01em] ${low ? 'text-red-600' : warn ? 'text-[#D83A2E]' : 'text-ink-2'}`}
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
          >
            {low ? `${Math.abs(remaining).toLocaleString()}` : `${remaining.toLocaleString()}`}
          </span>
          <span
            className="ml-1 text-[11px] font-medium lowercase tracking-normal text-mute"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            {low ? 'over' : 'left'}
          </span>
        </div>
      </div>

      <div className="h-1 overflow-hidden rounded-full bg-ink/5">
        <div
          className={`h-full rounded-full ${low ? 'bg-red-500' : warn ? 'bg-[#D83A2E]' : 'bg-stone-400'}`}
          style={{ width: `${Math.min(100, used)}%` }}
        />
      </div>

      {telescoping && (
        <p className="mt-2 text-[11px] leading-relaxed text-ink-2">
          {telescoping.message}
        </p>
      )}
    </div>
  );
}

export function EnvelopeGrid({ envelopes }: EnvelopeGridProps) {
  if (envelopes.length === 0) {
    return <p className="text-mute text-sm">No envelopes for this cycle.</p>;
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

import type { Envelope } from '@/api/finance.api';

interface EnvelopeWatchlistProps {
  envelopes: Envelope[];
}

// Only surfaces envelopes the backend has flagged as telescoping.
// Telescoping means the server computed that at the current burn rate
// this envelope will overshoot its allocation before the cycle ends.
// Frontend threshold math (e.g. remaining < 20%) is time-blind and
// would produce false positives — half-paid rent with 25 days left
// is not pressure. Let the backend decide.
// Overspent envelopes are intentionally excluded: the money is already
// gone, there is no decision to make. They are visible in the full
// envelope grid below.
export function EnvelopeWatchlist({ envelopes }: EnvelopeWatchlistProps) {
  const watched = envelopes.filter(env => env.telescoping_notice);

  if (watched.length === 0) return null;

  return (
    <section>
      <div className="flex items-center gap-3 mb-2">
        <span className="h-px w-3 bg-[#EA580C]" />
        <h2 className="text-sm font-semibold text-stone-900">
          Envelope pressure
        </h2>
      </div>
      <div className="space-y-1.5">
        {watched.map(env => (
          <EnvelopeWatchRow key={env.id} env={env} />
        ))}
      </div>
    </section>
  );
}

function EnvelopeWatchRow({ env }: { env: Envelope }) {
  const remaining = parseFloat(env.remaining_kes);
  const overspent = remaining < 0;

  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-sm font-medium truncate ${overspent ? 'text-red-700' : 'text-stone-800'}`}>
            {env.name}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-stone-500">
            {env.telescoping_notice!.message}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">
            {parseFloat(env.spent_kes).toLocaleString()} of {parseFloat(env.allocated_kes).toLocaleString()} KES
          </p>
        </div>
        <p className={`flex-shrink-0 text-xs font-medium ${overspent ? 'text-red-600' : 'text-stone-500'}`}>
          {overspent
            ? `${Math.abs(remaining).toLocaleString()} over`
            : `${remaining.toLocaleString()} left`}
        </p>
      </div>
    </div>
  );
}

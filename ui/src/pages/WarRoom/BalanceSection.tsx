interface ContextEntry {
  slug: string;
  name: string;
  completed: number;
  active: number;
}

interface BalanceSectionProps {
  breakdown: ContextEntry[];
}

// Contexts carry no color here; the rule treatment distinguishes them, matching
// the fold rows. Share of the week is stated as share of total work, not as a
// completion rate mislabelled as balance.
const CONTEXT_DASH: Record<string, string | undefined> = {
  canonical: undefined,
  precision_drones: '3 2',
  personal: '1 2',
};

export function BalanceSection({ breakdown }: BalanceSectionProps) {
  const rows = breakdown.map((c) => ({
    slug: c.slug,
    name: c.name,
    total: c.completed + c.active,
    completed: c.completed,
  }));

  const grandTotal = rows.reduce((sum, r) => sum + r.total, 0);
  if (!grandTotal) return null;

  return (
    <section>
      <h2 className="mb-3 text-[13px] font-medium text-ink-2">Where the week went</h2>

      {rows.map((row) => {
        const share = Math.round((row.total / grandTotal) * 100);
        return (
          <div
            key={row.slug}
            className="grid grid-cols-[1fr_auto] items-baseline gap-x-5 border-t border-rule py-3"
          >
            <p className="flex min-w-0 items-center gap-2.5 text-[15px] text-sumi">
              <svg
                aria-hidden="true"
                width="18"
                height="1"
                viewBox="0 0 18 1"
                className="flex-shrink-0 text-ink-2"
                preserveAspectRatio="none"
              >
                <line
                  x1="0"
                  y1="0.5"
                  x2="18"
                  y2="0.5"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray={CONTEXT_DASH[row.slug]}
                />
              </svg>
              <span className="truncate">{row.name}</span>
            </p>
            <p className="measure text-[13px] text-ink-2">
              <span className="text-sumi">{share}%</span> of the week ·{' '}
              {row.completed} of {row.total} done
            </p>
          </div>
        );
      })}
    </section>
  );
}

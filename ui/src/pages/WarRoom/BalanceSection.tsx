interface ContextEntry {
  slug: string;
  name: string;
  completed: number;
  active: number;
}

interface BalanceSectionProps {
  breakdown: ContextEntry[];
}

const CTX_COLOR: Record<string, string> = {
  canonical: '#E8540D',
  precision_drones: '#6E66C9',
  personal: '#5A8A6E',
};

function ctxColor(slug: string): string {
  return CTX_COLOR[slug] ?? '#8A8499';
}

function tiltLine(rows: { name: string; pct: number }[]): string | null {
  if (rows.length < 2) return null;
  const sorted = [...rows].sort((a, b) => b.pct - a.pct);
  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];
  if (top.pct === 0) return null;
  return `tilt: ${Math.round(top.pct * 100)}% ${top.name.toLowerCase()}, ${Math.round(bottom.pct * 100)}% ${bottom.name.toLowerCase()}`;
}

export function BalanceSection({ breakdown }: BalanceSectionProps) {
  if (!breakdown.length) return null;

  const rows = breakdown.map(b => {
    const total = b.completed + b.active;
    const pct = total > 0 ? b.completed / total : 0;
    return { ...b, total, pct };
  });

  const tilt = tiltLine(rows);

  return (
    <section
      className="card-frost px-5 py-5 md:px-6 md:py-5"
      style={{ borderRadius: 20 }}
    >
      <div className="flex flex-col items-start gap-2 mb-2 md:flex-row md:justify-between md:gap-4">
        <div className="min-w-0 w-full md:w-auto">
          <p className="eyebrow">Dual-job balance · this week</p>
          <h3
            className="mt-1 text-ink m-0 max-w-none md:max-w-[19rem]"
            style={{ fontFamily: 'Fraunces, ui-serif', fontSize: 22, lineHeight: 1.25, fontWeight: 400 }}
          >
            The two flags you carry, and the third you keep dropping.
          </h3>
        </div>
        {tilt && (
          <span
            className="text-primary flex-shrink-0 self-start md:self-auto"
            style={{
              fontFamily: 'Caveat, cursive',
              fontSize: 18,
              fontWeight: 500,
              transform: 'rotate(-1deg)',
              display: 'inline-block',
            }}
          >
            {tilt}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-4">
        {rows.map(row => {
          const c = ctxColor(row.slug);
          return (
            <div key={row.slug} className="flex flex-col gap-2">
              <div
                className="flex items-center gap-2 text-[10.5px] tracking-[.1em] uppercase font-medium text-ink-2"
                style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
              >
                <span className="w-2 h-2 rounded-[2px]" style={{ background: c }} />
                {row.name}
              </div>
              <div className="flex items-baseline gap-2">
                <span
                  className="text-ink leading-none"
                  style={{
                    fontFamily: 'Fraunces, ui-serif',
                    fontWeight: 300,
                    fontSize: 24,
                    fontVariationSettings: '"opsz" 144',
                  }}
                >
                  {row.completed}
                  <span className="text-mute"> / {row.total}</span>
                </span>
                <span
                  className="text-[11px] text-mute font-medium"
                  style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
                >
                  {Math.round(row.pct * 100)}% defeated
                </span>
              </div>
              <div className="h-1.5 rounded-[3px] bg-ink/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-[3px] transition-[width]"
                  style={{ width: `${row.pct * 100}%`, background: c, transitionDuration: '1200ms' }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

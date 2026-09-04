import { useMemo, useState } from 'react';

import { PageWrapper } from '@/components/layout/PageWrapper';
import { getBriefings } from '@/api/intelligence.api';
import { useQuery } from '@tanstack/react-query';

function StatusPill({ status }: { status: 'normal' | 'heavy' | 'critical' }) {
  const cls =
    status === 'critical'
      ? 'border-red-200 bg-red-50 text-red-700'
      : status === 'heavy'
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700';
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}>{status}</span>;
}

export function Reports() {
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['briefings', page],
    queryFn: () => getBriefings(page, 14),
  });

  const rows = data?.results ?? [];
  const totalPages = useMemo(() => Math.max(1, Math.ceil((data?.count ?? 0) / 14)), [data?.count]);


  console.log(data,"results data for reports");

  return (
    <PageWrapper title="Reports" subtitle="Daily briefings archive">
      {isLoading ? (
        <div className="p-6 text-sm bg-surface border rounded-lg border-ink/15 text-ink-2">Loading reports...</div>
      ) : (
        <div className="overflow-hidden bg-surface border rounded-lg border-ink/15">
          {rows.length === 0 ? (
            <div className="p-6 text-sm text-ink-2">No briefings yet.</div>
          ) : rows.map((row) => {
            const expanded = row.id === openId;
            return (
              <div key={row.id ?? `${row.report_date}-${row.created_at}`} className="border-b border-ink/10 last:border-b-0">
                <button
                  onClick={() => setOpenId(expanded ? null : (row.id ?? null))}
                  className="w-full px-4 py-3 text-left transition-colors hover:bg-surface"
                >
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-ink">{new Date(row.report_date).toLocaleDateString('en-GB')}</p>
                    <StatusPill status={row.status} />
                    <span className="ml-auto text-xs text-mute">{expanded ? 'Hide' : 'Open'}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-2 line-clamp-2">{row.summary}</p>
                </button>
                {expanded && (
                  <div className="px-4 pb-4">
                    {row.mood_summary && (
                      <div className="px-3 py-2 mb-3 border rounded-md border-ink/15 bg-surface">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-2">Mood Summary</p>
                        <p className="mt-1 text-sm text-ink-2">{row.mood_summary}</p>
                      </div>
                    )}
                    <div className="px-3 py-2 bg-surface border rounded-md border-ink/15">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-2">{row.summary}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between mt-4 text-sm">
        <button
          onClick={() => setPage(p => Math.max(1, p - 1))}
          disabled={page <= 1}
          className="rounded-md border border-ink/15 bg-surface px-3 py-1.5 text-ink-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Previous
        </button>
        <span className="text-ink-2">Page {page} / {totalPages}</span>
        <button
          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          disabled={page >= totalPages}
          className="rounded-md border border-ink/15 bg-surface px-3 py-1.5 text-ink-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </PageWrapper>
  );
}

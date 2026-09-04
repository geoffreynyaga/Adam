import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { BriefingContent } from '@/components/intelligence/BriefingContent';
import { financeApi, type FinanceAnalysis, type FinanceAnalysisKind } from '@/api/finance.api';

const STORAGE_KEY = 'finance:analysis:expanded';
const INITIAL_VISIBLE_COUNT = 5;
const EXPANDED_VISIBLE_COUNT = 10;

const KIND_LABEL: Record<FinanceAnalysisKind, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

const STATUS_DOT: Record<FinanceAnalysis['status'], string> = {
  pending: 'bg-stone-300',
  running: 'bg-stone-400 animate-pulse',
  ok: 'bg-surface-2',
  failed: 'bg-red-500',
};

function formatPeriod(a: FinanceAnalysis): string {
  if (a.kind === 'daily') return a.period_start;
  if (a.kind === 'weekly') return `${a.period_start} to ${a.period_end}`;
  return `${a.period_start} cycle`;
}

function AnalysisRow({ analysis }: { analysis: FinanceAnalysis }) {
  const [expanded, setExpanded] = useState(false);
  const qc = useQueryClient();

  const retry = useMutation({
    mutationFn: () => financeApi.retryAnalysis(analysis.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance', 'analyses'] }),
  });

  const isFailed = analysis.status === 'failed';
  const canExpand = analysis.status === 'ok';

  return (
    <div className="min-w-0 border-b border-ink/10 last:border-b-0">
      <button
        onClick={() => canExpand && setExpanded(!expanded)}
        disabled={!canExpand}
        className="flex w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left hover:bg-surface transition-colors disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className={`inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 ${STATUS_DOT[analysis.status]}`} />

        <span
          className="text-[10px] font-bold uppercase tracking-widest text-mute w-14 flex-shrink-0"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
        >
          {KIND_LABEL[analysis.kind]}
        </span>

        <span
          className="text-xs text-ink-2 flex-shrink-0 truncate"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {formatPeriod(analysis)}
        </span>

        <span
          className="text-[10px] font-medium uppercase tracking-wider text-ink-2 flex-shrink-0 truncate"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          · {analysis.context_name}
        </span>

        <span
          className="min-w-0 flex-1 truncate text-sm text-ink-2"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
        >
          {analysis.status === 'ok' && analysis.summary}
          {analysis.status === 'failed' && (
            <span className="text-red-600">Failed: {String(analysis.error_detail?.message || '').slice(0, 120)}</span>
          )}
          {(analysis.status === 'pending' || analysis.status === 'running') && (
            <span className="text-mute">{analysis.status === 'running' ? 'Running...' : 'Queued'}</span>
          )}
        </span>

        {canExpand && (
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            className={`transition-transform duration-200 text-mute flex-shrink-0 ${expanded ? 'rotate-180' : ''}`}
          >
            <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>

      {isFailed && (
        <div className="px-4 pb-2">
          <button
            onClick={() => retry.mutate()}
            disabled={retry.isPending}
            className="text-[11px] font-medium px-2 py-0.5 rounded border border-ink/15 text-ink-2 hover:bg-surface disabled:opacity-50"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {retry.isPending ? 'Queuing...' : `Retry (attempt ${analysis.retry_count + 1})`}
          </button>
        </div>
      )}

      {expanded && canExpand && (
        <div className="min-w-0 overflow-hidden px-4 pb-4 pt-1 bg-surface/50">
          <BriefingContent text={analysis.body_md} />
          <div className="mt-3 text-[10px] text-mute" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {analysis.model_used} · ${analysis.cost_usd}
          </div>
        </div>
      )}
    </div>
  );
}

export function AnalysisAccordion() {
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);

  const { data: analyses = [], isLoading } = useQuery({
    queryKey: ['finance', 'analyses'],
    queryFn: () => financeApi.getAnalyses({ days: 30 }),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (q) => {
      const data = q.state.data as FinanceAnalysis[] | undefined;
      const hasInFlight = data?.some((a) => a.status === 'pending' || a.status === 'running');
      return hasInFlight ? 5000 : false;
    },
  });

  function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) setVisibleCount(INITIAL_VISIBLE_COUNT);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // storage unavailable
    }
  }

  const failedCount = analyses.filter((a) => a.status === 'failed').length;
  const latest = analyses[0];
  const visibleAnalyses = analyses.slice(0, visibleCount);
  const canShowMore = analyses.length > INITIAL_VISIBLE_COUNT && visibleCount === INITIAL_VISIBLE_COUNT;
  const canShowLess = visibleCount > INITIAL_VISIBLE_COUNT;

  return (
    <div className="min-w-0 overflow-hidden rounded-xl bg-surface border border-ink/15">
      <button
        onClick={toggle}
        className="flex w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left hover:bg-surface transition-colors"
      >
        <span
          className="text-[10px] font-bold uppercase tracking-widest text-mute"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
        >
          Analysis log
        </span>

        <span className="min-w-0 flex-1 text-xs text-ink-2 truncate" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {isLoading && 'Loading...'}
          {!isLoading && analyses.length === 0 && 'No briefs yet. Daily runs at 23:50.'}
          {!isLoading && latest && (
            <>
              <span className="text-ink-2 font-medium">{KIND_LABEL[latest.kind]}</span>
              <span className="text-mute"> · {formatPeriod(latest)} · {latest.context_name}</span>
              {latest.status === 'ok' && <span className="text-ink-2"> — {latest.summary.slice(0, 60)}</span>}
            </>
          )}
        </span>

        {failedCount > 0 && (
          <span className="text-[11px] text-red-600 font-medium flex-shrink-0" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {failedCount} failed
          </span>
        )}

        <span className="text-[11px] text-mute flex-shrink-0" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {analyses.length}
        </span>

        <svg
          width="10"
          height="10"
          viewBox="0 0 12 12"
          fill="none"
          className={`transition-transform duration-200 text-mute flex-shrink-0 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="max-h-[32rem] min-w-0 overflow-y-auto border-t border-ink/10">
          {analyses.length === 0 ? (
            <p className="p-4 text-xs text-mute">
              No briefs yet. Daily runs at 23:50, weekly on Sunday at 23:50, monthly on the 24th at 22:00.
            </p>
          ) : (
            <>
              {visibleAnalyses.map((a) => <AnalysisRow key={a.id} analysis={a} />)}
              {(canShowMore || canShowLess) && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-[11px] text-mute" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                    Showing {visibleAnalyses.length} of {analyses.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(canShowMore ? EXPANDED_VISIBLE_COUNT : INITIAL_VISIBLE_COUNT)}
                    className="text-[11px] font-medium text-ink-2 hover:text-ink"
                    style={{ fontFamily: 'Inter, ui-sans-serif' }}
                  >
                    {canShowMore ? 'Show 10' : 'Show fewer'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

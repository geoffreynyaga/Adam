import { useQuery, useQueryClient } from '@tanstack/react-query';

import { AnalysisAccordion } from './AnalysisAccordion';
import { Button } from '@/components/ui/Button';
import { CaptureReviewQueue } from './CaptureReviewQueue';
import { CooldownSurface } from './CooldownSurface';
import { EnvelopeGrid } from './EnvelopeGrid';
import { EnvelopeWatchlist } from './EnvelopeWatchlist';
import { FinanceSettingsDrawer } from './FinanceSettingsDrawer';
import { InterContextTransferList } from './InterContextTransferList';
import { InterContextTransferPanel } from './InterContextTransferPanel';
import { NewTransactionPanel } from './NewTransactionPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { PinGate } from './PinGate';
import { RecentTransactions } from './RecentTransactions';
import { RunwayHero } from './RunwayHero';
import { TransactionQuickAdd } from './TransactionQuickAdd';
import { financeApi } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';
import { useState } from 'react';

function SectionHeading({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="flex items-center gap-3 mb-3">
      <span className="h-px w-3 bg-[#D83A2E]" />
      <div>
        <h2
          className="text-[15px] font-semibold tracking-[-0.005em] text-ink"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
        >
          {title}
        </h2>
        <p
          className="text-[11px] font-medium uppercase tracking-[0.06em] text-mute"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
        >
          {blurb}
        </p>
      </div>
    </div>
  );
}

export function Finance() {
  const [unlocked, setUnlocked] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [transferPanelOpen, setTransferPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const qc = useQueryClient();

  const { data: cycle, isLoading: cycleLoading } = useQuery({
    queryKey: ['finance', 'cycle'],
    queryFn: financeApi.getCurrentCycle,
    enabled: unlocked,
    retry: false,
    refetchOnWindowFocus: false,
    throwOnError: false,
  });

  const { data: runway } = useQuery({
    queryKey: ['finance', 'runway'],
    queryFn: financeApi.getRunway,
    enabled: unlocked,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const { data: transactions } = useQuery({
    queryKey: ['finance', 'transactions', cycle?.id],
    queryFn: () => financeApi.getTransactions(cycle?.id),
    enabled: unlocked && !!cycle,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const { data: prespent } = useQuery({
    queryKey: ['finance', 'prespent'],
    queryFn: financeApi.getPreSpent,
    enabled: unlocked,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const { data: transfers } = useQuery({
    queryKey: ['finance', 'transfers'],
    queryFn: financeApi.getTransfers,
    enabled: unlocked,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: unlocked,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const { data: reviewItems = [] } = useQuery({
    queryKey: ['finance', 'capture-review'],
    queryFn: financeApi.listCaptureReview,
    enabled: unlocked,
    retry: false,
    refetchOnWindowFocus: true,
  });

  if (!unlocked) {
    return (
      <PageWrapper title="Finance" subtitle="Runway first. Balance second.">
        <PinGate onUnlocked={() => setUnlocked(true)} />
      </PageWrapper>
    );
  }

  if (cycleLoading || !cycle) {
    return (
      <PageWrapper title="Finance" subtitle="Runway first. Balance second.">
        <p className="p-6 text-sm text-mute">Loading cycle...</p>
      </PageWrapper>
    );
  }

  const onChanged = () => qc.invalidateQueries({ queryKey: ['finance'] });
  const hasOpenInterContextTransfers = (transfers ?? []).some(
    (transfer) =>
      transfer.transfer_kind === 'loan' && parseFloat(transfer.outstanding_amount_kes) > 0,
  );

  return (
    <>
      <PageWrapper
        title="Finance"
        hideSubtitleOnMobile
        mobileNativeScroll
        headerClassName="py-3.5 md:py-5"
        mainClassName="pt-3 md:pt-5"
        action={
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSettingsOpen(true)}
              className="px-2 sm:px-3"
              aria-label="Finance settings"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span className="hidden sm:inline">Settings</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setTransferPanelOpen(true)}
              className="px-2 sm:px-3"
              aria-label="Add inter-context transfer"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                hideSubtitleOnMobile
                <path d="M17 17H7l3 3" />
                <path d="M17 7 7 17" />
              </svg>
              <span className="hidden sm:inline">+ Add inter transfer</span>
            </Button>
            <Button size="sm" onClick={() => setPanelOpen(true)}>
              + Add transaction
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Full-width runway anchor */}
          <RunwayHero cycle={cycle} runway={runway ?? null} transactions={transactions ?? []} />

          {/* Two-column body */}
          <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-5 items-start">
            {/* Center lane: input and interpretation */}
            <div className="min-w-0 space-y-5">
              <TransactionQuickAdd cycleId={cycle.id} onCreated={onChanged} />

              <CaptureReviewQueue items={reviewItems} onChanged={onChanged} />

              <AnalysisAccordion />

              <section>
                <SectionHeading
                  title="Recent activity"
                  blurb="Latest transactions in this cycle."
                />
                <RecentTransactions transactions={transactions ?? []} envelopes={cycle.envelopes} />
              </section>

              <section>
                <SectionHeading title="Envelopes" blurb="KES allocations for the current cycle." />
                <EnvelopeGrid envelopes={cycle.envelopes} />
              </section>
            </div>

            {/* Right rail: obligations and pressure points */}
            <div className="space-y-4 lg:sticky lg:top-0">
              <CooldownSurface items={prespent ?? []} />

              {hasOpenInterContextTransfers && (
                <section>
                  <SectionHeading
                    title="Inter-context transfers"
                    blurb="Loans between contexts that still need to come home."
                  />
                  <InterContextTransferList transfers={transfers ?? []} contexts={jobContexts} />
                </section>
              )}

              <EnvelopeWatchlist envelopes={cycle.envelopes} />
            </div>
          </div>
        </div>
      </PageWrapper>

      <NewTransactionPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        envelopes={cycle.envelopes}
      />
      <InterContextTransferPanel
        open={transferPanelOpen}
        onClose={() => setTransferPanelOpen(false)}
      />
      <FinanceSettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}

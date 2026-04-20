import { useQuery, useQueryClient } from '@tanstack/react-query';

import { AnalysisAccordion } from './AnalysisAccordion';
import { Button } from '@/components/ui/Button';
import { CooldownSurface } from './CooldownSurface';
import { EnvelopeGrid } from './EnvelopeGrid';
import { FinanceSettingsDrawer } from './FinanceSettingsDrawer';
import { NewTransactionPanel } from './NewTransactionPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { PinGate } from './PinGate';
import { RecentTransactions } from './RecentTransactions';
import { RunwayHero } from './RunwayHero';
import { TransactionQuickAdd } from './TransactionQuickAdd';
import { financeApi } from '@/api/finance.api';
import { useState } from 'react';

function SectionHeading({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="flex items-center gap-3 mb-3">
      <span className="h-px w-3 bg-[#EA580C]" />
      <div>
        <h2 className="text-sm font-semibold text-stone-900">{title}</h2>
        <p className="text-xs text-stone-500">{blurb}</p>
      </div>
    </div>
  );
}

export function Finance() {
  const [unlocked, setUnlocked] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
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
        <p className="p-6 text-sm text-stone-400">Loading cycle...</p>
      </PageWrapper>
    );
  }

  const onChanged = () => qc.invalidateQueries({ queryKey: ['finance'] });

  return (
    <>
    <PageWrapper
      title="Finance"
      subtitle="Runway first. Capture fast. Review calmly."
      action={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setSettingsOpen(true)}>
            Settings
          </Button>
          <Button size="sm" onClick={() => setPanelOpen(true)}>
            + Add transaction
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <RunwayHero cycle={cycle} runway={runway ?? null} />

        <AnalysisAccordion />

        <TransactionQuickAdd cycleId={cycle.id} onCreated={onChanged} />

        <CooldownSurface items={prespent ?? []} />


        <section>
          <SectionHeading
            title="Envelopes"
            blurb="KES allocations for the current cycle, with the smallest useful amount of chrome."
          />
          <EnvelopeGrid envelopes={cycle.envelopes} />
        </section>

        <section>
          <SectionHeading
            title="Recent activity"
            blurb="Latest transactions in this cycle."
          />
          <RecentTransactions transactions={transactions ?? []} envelopes={cycle?.envelopes ?? []} />
        </section>
      </div>
    </PageWrapper>
    <NewTransactionPanel
      open={panelOpen}
      onClose={() => setPanelOpen(false)}
      envelopes={cycle.envelopes}
    />
    <FinanceSettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}

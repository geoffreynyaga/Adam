import { CommitmentsTab } from './settings/CommitmentsTab';
import { EnvelopesTab } from './settings/EnvelopesTab';
import { GeneralTab } from './settings/GeneralTab';
import { IncomeSourcesTab } from './settings/IncomeSourcesTab';
import { SocialContextsTab } from './settings/SocialContextsTab';
import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';
import { useState } from 'react';

type Tab = 'general' | 'envelopes' | 'commitments' | 'income' | 'social';

const TABS: { id: Tab; label: string; blurb: string }[] = [
  {
    id: 'general',
    label: 'General',
    blurb: 'Default job context for finance captures and other global settings.',
  },
  {
    id: 'envelopes',
    label: 'Envelopes',
    blurb: 'Per-cycle spending buckets (this month only). Commitment-backed envelopes are managed under Commitments.',
  },
  {
    id: 'commitments',
    label: 'Commitments',
    blurb: 'Long-running obligations. Each active commitment auto-creates its envelope in every new cycle.',
  },
  {
    id: 'income',
    label: 'Income sources',
    blurb: 'The list you can pick from when logging incoming money. Claude also uses this list when auto-capturing.',
  },
  {
    id: 'social',
    label: 'Social contexts',
    blurb: 'The "who were you with" tags for transactions. Seed defaults, then edit to match your actual life.',
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function FinanceSettingsDrawer({ open, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('general');
  const active = TABS.find(t => t.id === tab)!;

  return (
    <ResponsiveOverlayPanel
      open={open}
      onClose={onClose}
      title="Finance settings"
      description={active.blurb}
      desktopWidthClassName="sm:max-w-[680px]"
      bodyClassName="p-0"
    >
      <div className="border-b border-stone-100 px-4 pt-3 sm:px-6">
              <div className="flex gap-1">
                {TABS.map(t => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={
                      'px-3 py-2 text-xs font-semibold border-b-2 transition-colors ' +
                      (t.id === tab
                        ? 'border-stone-900 text-stone-900'
                        : 'border-transparent text-stone-400 hover:text-stone-700')
                    }
                    style={{ fontFamily: 'Inter, ui-sans-serif' }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
      </div>

      <div className="px-4 py-4 sm:px-6 sm:py-5">
              {tab === 'general' && <GeneralTab />}
              {tab === 'envelopes' && <EnvelopesTab />}
              {tab === 'commitments' && <CommitmentsTab />}
              {tab === 'income' && <IncomeSourcesTab />}
              {tab === 'social' && <SocialContextsTab />}
      </div>
    </ResponsiveOverlayPanel>
  );
}

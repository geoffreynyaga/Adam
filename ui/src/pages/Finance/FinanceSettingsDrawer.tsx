import { AnimatePresence, motion } from 'framer-motion';

import { CommitmentsTab } from './settings/CommitmentsTab';
import { EnvelopesTab } from './settings/EnvelopesTab';
import { GeneralTab } from './settings/GeneralTab';
import { IncomeSourcesTab } from './settings/IncomeSourcesTab';
import { SocialContextsTab } from './settings/SocialContextsTab';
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
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/20"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col bg-white shadow-xl md:w-[680px] md:max-w-[680px]"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <div className="flex items-start justify-between flex-shrink-0 px-6 py-5 border-b border-stone-100">
              <div>
                <p
                  className="text-sm font-bold text-stone-900"
                  style={{ fontFamily: 'Syne, ui-sans-serif' }}
                >
                  Finance settings
                </p>
                <p className="mt-1 text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                  {active.blurb}
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-1 -mr-1 transition-colors text-stone-400 hover:text-stone-700"
                aria-label="Close settings"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="flex-shrink-0 px-6 pt-3 border-b border-stone-100">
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

            <div className="flex-1 px-6 py-5 overflow-y-auto">
              {tab === 'general' && <GeneralTab />}
              {tab === 'envelopes' && <EnvelopesTab />}
              {tab === 'commitments' && <CommitmentsTab />}
              {tab === 'income' && <IncomeSourcesTab />}
              {tab === 'social' && <SocialContextsTab />}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

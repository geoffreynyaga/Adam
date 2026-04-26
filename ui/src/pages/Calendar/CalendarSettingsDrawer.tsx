import { GeneralTab } from './settings/GeneralTab';
import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';
import { useState } from 'react';

type Tab = 'general';

const TABS: { id: Tab; label: string; blurb: string }[] = [
  {
    id: 'general',
    label: 'General',
    blurb: 'Default job context pre-selected when adding notes to staged calendar events.',
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CalendarSettingsDrawer({ open, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('general');
  const active = TABS.find(t => t.id === tab)!;

  return (
    <ResponsiveOverlayPanel
      open={open}
      onClose={onClose}
      title="Calendar settings"
      description={active.blurb}
      desktopWidthClassName="sm:max-w-[480px]"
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
      </div>
    </ResponsiveOverlayPanel>
  );
}

import { cn } from '@/lib/utils';

type PeopleView = 'list' | 'graph';

interface ViewToggleProps {
  active: PeopleView;
  onChange: (v: PeopleView) => void;
}

export function ViewToggle({ active, onChange }: ViewToggleProps) {
  return (
    <div className="flex items-center rounded-xl border border-ink/10 bg-white/55 p-1 shadow-sm backdrop-blur">
      {(['list', 'graph'] as PeopleView[]).map(v => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors',
            active === v ? 'bg-ink text-cream shadow-sm' : 'text-ink-2 hover:bg-white/60 hover:text-ink'
          )}
          style={{ fontFamily: 'Geist, ui-sans-serif' }}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

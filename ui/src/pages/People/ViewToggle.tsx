import { cn } from '@/lib/utils';

type PeopleView = 'list' | 'graph';

interface ViewToggleProps {
  active: PeopleView;
  onChange: (v: PeopleView) => void;
}

export function ViewToggle({ active, onChange }: ViewToggleProps) {
  return (
    <div className="flex items-center bg-ink/5 rounded-md p-0.5">
      {(['list', 'graph'] as PeopleView[]).map(v => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={cn(
            'px-3 py-1.5 text-xs font-medium rounded-sm transition-colors capitalize',
            active === v ? 'bg-white/80 text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
          )}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

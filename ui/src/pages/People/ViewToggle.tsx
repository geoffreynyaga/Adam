import { cn } from '@/lib/utils';

type PeopleView = 'list' | 'graph';

interface ViewToggleProps {
  active: PeopleView;
  onChange: (v: PeopleView) => void;
}

export function ViewToggle({ active, onChange }: ViewToggleProps) {
  return (
    <div className="flex items-center bg-stone-100 rounded-md p-0.5">
      {(['list', 'graph'] as PeopleView[]).map(v => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={cn(
            'px-3 py-1.5 text-xs font-medium rounded-sm transition-colors capitalize',
            active === v ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
          )}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

import { JobContext, JobContextSetting, TaskStatus } from '@/types';
import { cn } from '@/lib/utils';

interface FilterBarProps {
  activeContext: JobContext | 'all';
  activeStatus: TaskStatus | 'all';
  onContextChange: (ctx: JobContext | 'all') => void;
  onStatusChange: (status: TaskStatus | 'all') => void;
  jobContexts: JobContextSetting[];
  contextsLoading?: boolean;
}

const statuses: { key: TaskStatus | 'all'; label: string }[] = [
  { key: 'all',       label: 'All'     },
  { key: 'active',    label: 'Active'  },
  { key: 'completed', label: 'Done'    },
  { key: 'snoozed',   label: 'Snoozed' },
  { key: 'stale',     label: 'Stale'   },
];

function PillGroup<T extends string>({
  options,
  active,
  onChange,
}: {
  options: { key: T; label: string }[];
  active: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {options.map(({ key, label }) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          className={cn(
            'px-3 py-1.5 text-xs rounded-md font-medium transition-colors',
            active === key
              ? 'bg-[#111827] text-white'
              : 'bg-white border border-stone-200 text-stone-500 hover:border-stone-300'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function FilterBar({ activeContext, activeStatus, onContextChange, onStatusChange, jobContexts, contextsLoading }: FilterBarProps) {
  const contextOptions: { key: JobContext | 'all'; label: string }[] = [
    { key: 'all', label: 'All' },
    ...jobContexts.map(ctx => ({ key: ctx.slug as JobContext, label: ctx.name })),
  ];

  return (
    <div className="flex items-center gap-4 flex-wrap">
      {contextsLoading ? (
        <div className="flex gap-1">
          {[80, 64, 72].map(w => (
            <div key={w} className="h-7 rounded-md bg-stone-100 animate-pulse" style={{ width: w }} />
          ))}
        </div>
      ) : (
        <PillGroup options={contextOptions} active={activeContext} onChange={onContextChange} />
      )}
      <div className="w-px h-4 bg-stone-200" />
      <PillGroup options={statuses} active={activeStatus} onChange={onStatusChange} />
    </div>
  );
}

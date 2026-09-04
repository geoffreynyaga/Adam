import React from 'react';

import { cn } from '@/lib/utils';

export interface SubtaskTreeItem {
  id: string;
  title: string;
  status?: 'active' | 'completed' | 'snoozed' | 'stale';
  completedAt?: string;
}

interface SubtaskTreeProps {
  items: SubtaskTreeItem[];
  busy?: boolean;
  className?: string;
  onToggle?: (item: SubtaskTreeItem) => void;
}

function formatCompletedDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function SubtaskTree({ items, busy = false, className, onToggle }: SubtaskTreeProps) {
  return (
    <ul className={cn('mt-1 flex flex-col', className)}>
      {items.map((item, index) => {
        const done = item.status === 'completed';
        const completedDate = formatCompletedDate(item.completedAt);
        const isLast = index === items.length - 1;
        const checkboxClass = cn(
          'absolute left-6 top-[5px] flex h-3.5 w-3.5 -translate-x-1/2 items-center justify-center rounded-[4px] border',
          done ? 'border-ink bg-ink text-white' : 'border-ink/30 bg-surface',
          onToggle && !done && 'transition-colors hover:border-ink/60',
        );

        return (
          <li key={item.id} className="relative min-h-[25px] pl-10 text-[12.5px]">
            <span
              aria-hidden="true"
              className={cn('absolute left-2 top-0 w-px bg-ink/15', isLast ? 'h-3' : 'h-full')}
            />
            <span
              aria-hidden="true"
              className="absolute left-2 top-3 h-3 w-4 -translate-y-full rounded-bl-md border-b border-l border-ink/20"
            />
            {onToggle ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  if (!busy) onToggle(item);
                }}
                disabled={busy}
                className={checkboxClass}
                aria-checked={done}
                role="checkbox"
              >
                {done && <span className="text-[9px] leading-none">✓</span>}
              </button>
            ) : (
              <span aria-hidden="true" className={checkboxClass} />
            )}
            <span
              className={cn('leading-snug', done ? 'text-ink-2/55 line-through' : 'text-ink-2')}
            >
              {item.title}
              {completedDate && <span className="ml-1">done {completedDate}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

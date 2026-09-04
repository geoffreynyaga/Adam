import * as React from 'react';

import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface SwitchRowProps {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  accent?: 'orange' | 'rose';
  disabled?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export function SwitchRow({
  title,
  description,
  checked,
  onCheckedChange,
  accent = 'orange',
  disabled = false,
  className,
  children,
}: SwitchRowProps) {
  const labelId = React.useId();
  const descriptionId = React.useId();
  const isRose = accent === 'rose';

  return (
    <div
      className={cn(
        'rounded-lg border bg-surface px-3 py-2.5 transition-colors',
        checked && isRose && 'border-rose-200 bg-rose-50/70',
        checked && !isRose && 'border-orange-200 bg-orange-50/70',
        !checked && 'border-stone-200',
        disabled && 'opacity-60',
        className,
      )}
    >
      <div
        className={cn('flex items-center gap-3', !disabled && 'cursor-pointer')}
        onClick={() => {
          if (!disabled) onCheckedChange(!checked);
        }}
      >
        <div className="min-w-0 flex-1">
          <p
            id={labelId}
            className={cn(
              'text-sm font-semibold leading-5',
              checked && isRose && 'text-rose-800',
              checked && !isRose && 'text-orange-800',
              !checked && 'text-stone-700',
            )}
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {title}
          </p>
          <p
            id={descriptionId}
            className={cn(
              'mt-0.5 text-xs leading-4',
              checked && isRose && 'text-rose-700',
              checked && !isRose && 'text-orange-700',
              !checked && 'text-stone-500',
            )}
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {description}
          </p>
        </div>
        <Switch
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
          accent={accent}
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          onClick={(event) => event.stopPropagation()}
        />
      </div>
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

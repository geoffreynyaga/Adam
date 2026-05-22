import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as React from 'react';

import { cn } from '@/lib/utils';

interface SwitchProps extends React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  accent?: 'orange' | 'rose';
  size?: 'sm' | 'md';
}

const Switch = React.forwardRef<React.ElementRef<typeof SwitchPrimitive.Root>, SwitchProps>(
  ({ className, accent = 'orange', size = 'md', ...props }, ref) => (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn(
        'adam-switch',
        size === 'sm' && 'adam-switch-sm',
        accent === 'rose' ? 'adam-switch-rose' : 'adam-switch-orange',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="adam-switch-thumb" />
    </SwitchPrimitive.Root>
  ),
);
Switch.displayName = SwitchPrimitive.Root.displayName;

export { Switch };

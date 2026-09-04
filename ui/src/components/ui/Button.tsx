import { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'light';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-[#D83A2E] focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none',
        size === 'md' && 'min-h-[48px] px-5 text-sm',
        size === 'sm' && 'min-h-[36px] px-3 text-xs',
        variant === 'primary' && 'bg-[#D83A2E] hover:bg-[#B92E24] text-white',
        variant === 'secondary' && 'bg-[#F4F4F1] hover:bg-[#1f2937] text-white',
        variant === 'ghost' && 'bg-transparent hover:bg-stone-100 text-stone-700',
        variant === 'light' && 'bg-surface text-[#F4F4F1] hover:bg-stone-100',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

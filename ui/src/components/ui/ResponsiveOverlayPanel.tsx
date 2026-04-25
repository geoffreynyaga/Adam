import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, [breakpoint]);

  return isMobile;
}

interface ResponsiveOverlayPanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  desktopWidthClassName?: string;
  bodyClassName?: string;
}

export function ResponsiveOverlayPanel({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  desktopWidthClassName = 'sm:max-w-[420px]',
  bodyClassName,
}: ResponsiveOverlayPanelProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={nextOpen => { if (!nextOpen) onClose(); }}>
        <DrawerContent>
          <DrawerHeader className="px-4 pb-4">
            <DrawerTitle style={{ fontFamily: 'Syne, ui-sans-serif' }}>{title}</DrawerTitle>
            <DrawerDescription className={description ? undefined : 'sr-only'} style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {description ?? title}
            </DrawerDescription>
          </DrawerHeader>
          <div className={cn('flex-1 overflow-y-auto px-4 pb-4', bodyClassName)}>{children}</div>
          {footer && <DrawerFooter>{footer}</DrawerFooter>}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={nextOpen => { if (!nextOpen) onClose(); }}>
      <SheetContent side="right" className={cn('w-full p-0', desktopWidthClassName)} showCloseButton={false}>
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between border-b border-stone-100 px-6 py-5">
            <SheetHeader>
              <SheetTitle style={{ fontFamily: 'Syne, ui-sans-serif' }}>{title}</SheetTitle>
              <SheetDescription className={description ? undefined : 'sr-only'} style={{ fontFamily: 'Inter, ui-sans-serif' }}>
                {description ?? title}
              </SheetDescription>
            </SheetHeader>
            <button
              onClick={onClose}
              className="p-1 -mr-1 text-stone-400 transition-colors hover:text-stone-700"
              aria-label={`Close ${title}`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className={cn('flex-1 overflow-y-auto px-6 py-5', bodyClassName)}>{children}</div>
          {footer && <SheetFooter className="border-t border-stone-100 px-6 py-4">{footer}</SheetFooter>}
        </div>
      </SheetContent>
    </Sheet>
  );
}

import { ReactNode } from 'react';

interface PageWrapperProps {
  title: string;
  subtitle?: string;
  hideSubtitleOnMobile?: boolean;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  mainClassName?: string;
}

export function PageWrapper({
  title,
  subtitle,
  hideSubtitleOnMobile = false,
  action,
  children,
  className = '',
  headerClassName = '',
  mainClassName = '',
}: PageWrapperProps) {
  return (
    <div className={`flex flex-col h-full  ${className}`}>
      <header className={`flex flex-shrink-0 items-center justify-between border-b border-stone-100 bg-stone-50 px-4 py-4 md:px-6 md:py-5 ${headerClassName}`}>
        <div className="flex-1 min-w-0">
          <h1 className="text-base md:text-lg font-semibold text-stone-900" style={{ fontFamily: 'Inter, ui-sans-serif' }}>{title}</h1>
          {subtitle && (
            <p className={`text-sm text-stone-400 mt-0.5 ${hideSubtitleOnMobile ? 'hidden md:block' : ''}`}>
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="ml-4 flex-shrink-0">{action}</div>}
      </header>
      <main className={`flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5 ${mainClassName}`}>
        {children}
      </main>
    </div>
  );
}

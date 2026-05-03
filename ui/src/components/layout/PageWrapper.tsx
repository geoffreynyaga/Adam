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
      <header className={`flex flex-shrink-0 items-center justify-between px-4 py-4 md:px-6 md:py-5 ${headerClassName}`}>
        <div className="flex-1 min-w-0">
          <h1
            className="text-ink leading-[1.1]"
            style={{
              fontFamily: 'Fraunces, ui-serif',
              fontWeight: 400,
              fontSize: 'clamp(22px, 2.4vw, 28px)',
              fontVariationSettings: '"opsz" 144, "SOFT" 80',
              letterSpacing: '-0.01em',
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className={`mt-1 text-mute eyebrow ${hideSubtitleOnMobile ? 'hidden md:block' : ''}`}
              style={{ letterSpacing: '.12em' }}
            >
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

import { ReactNode } from 'react';

interface PageWrapperProps {
  title: string;
  subtitle?: string;
  aiMessage?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PageWrapper({ title, subtitle, aiMessage, action, children, className = '' }: PageWrapperProps) {
  return (
    <div className={`flex flex-col h-full  ${className}`}>
      <header className="flex-shrink-0 px-4 md:px-6 py-4 md:py-5 border-b border-stone-100 bg-white flex items-start justify-between">
        <div className="flex-1 min-w-0 w-full ">
          <h1 className="text-base md:text-lg font-semibold text-stone-900" style={{ fontFamily: 'Inter, ui-sans-serif' }}>{title}</h1>
          {subtitle && <p className="text-sm text-stone-400 mt-0.5">{subtitle}</p>}
          {aiMessage && (
            <div className="flex items-start gap-2 mt-3">
              {/* Squiggly arrow pointing right toward the message */}
              <svg
                width="28"
                height="22"
                viewBox="0 0 28 22"
                fill="none"
                className="flex-shrink-0 mt-0.5"
              >
                <path
                  d="M2 11 C6 4, 10 18, 14 11 C18 4, 22 18, 26 11"
                  stroke="#EA580C"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M22 7 L26 11 L22 15"
                  stroke="#EA580C"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p
                className="text-base text-stone-700 leading-snug"
                style={{ fontFamily: 'Fraunces, serif', fontWeight: 400, fontSize: '1rem', fontStyle: 'italic' }}
              >
                {aiMessage}
              </p>
            </div>
          )}
        </div>
        {action && <div className="ml-4 flex-shrink-0">{action}</div>}
      </header>
      <main className="flex-1 overflow-y-auto px-4 md:px-6 py-4 md:py-5">
        {children}
      </main>
    </div>
  );
}

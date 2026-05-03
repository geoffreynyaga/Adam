interface PanelCloseButtonProps {
  onClick: () => void;
  ariaLabel: string;
  className?: string;
}

export function PanelCloseButton({ onClick, ariaLabel, className }: PanelCloseButtonProps) {
  return (
    <button
      onClick={onClick}
      className={className ?? 'p-1 -mr-1 text-stone-400 transition-colors hover:text-stone-700'}
      aria-label={ariaLabel}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

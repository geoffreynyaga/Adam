import { StaleItem } from '@/types';

interface StaleItemRowProps {
  item: StaleItem;
  onClick?: () => void;
  onDismiss?: () => void;
  onReactivate?: () => void;
}

export function StaleItemRow({ item, onClick, onDismiss, onReactivate }: StaleItemRowProps) {
  const isCritical = item.daysSinceTouch >= 7;

  return (
    <div
      className="flex items-center gap-3 px-3 py-2.5 rounded-[10px] cursor-pointer transition-colors"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={event => {
        if ((event.key === 'Enter' || event.key === ' ') && onClick) {
          event.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(90,138,110,.08)')}
      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
    >
      {/* Dust glyph + title */}
      <span
        className="text-[#5A8A6E]/60 select-none"
        style={{ fontSize: 14 }}
        aria-hidden="true"
      >
        ∿
      </span>
      <span className="flex-1 min-w-0 text-[14px] text-[#3F5944] truncate">
        {item.title}
      </span>

      {/* Days since meta */}
      <span
        className="text-[11px] tracking-[.04em] font-medium flex-shrink-0"
        style={{
          fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace',
          color: isCritical ? '#B45309' : '#6F8973',
        }}
      >
        untouched · {item.daysSinceTouch}d
      </span>

      {/* Actions */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          onClick={event => {
            event.stopPropagation();
            onReactivate?.();
          }}
          className="text-xs text-[#3F5944] font-medium px-2.5 py-1.5 rounded-[8px] border bg-surface-2 hover:bg-surface transition-colors"
          style={{ borderColor: 'rgba(90,138,110,.25)' }}
        >
          Reactivate
        </button>
        <button
          onClick={event => {
            event.stopPropagation();
            onDismiss?.();
          }}
          className="text-xs text-[#3F5944]/70 hover:text-[#3F5944] px-2.5 py-1.5 rounded-[8px] transition-colors"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

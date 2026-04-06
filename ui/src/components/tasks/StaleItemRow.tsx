import { StaleItem } from '@/types';

interface StaleItemRowProps {
  item: StaleItem;
  onClick?: () => void;
  onDismiss?: () => void;
  onReactivate?: () => void;
}

export function StaleItemRow({ item, onClick, onDismiss, onReactivate }: StaleItemRowProps) {
  // Escalate colour as days grow: amber → red past 7d
  const isCritical = item.daysSinceTouch >= 7;
  const counterColor = isCritical ? '#DC2626' : '#D97706';

  return (
    <div
      className="bg-white border border-stone-200 rounded-lg px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer hover:bg-stone-50"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={event => {
        if ((event.key === 'Enter' || event.key === ' ') && onClick) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      {/* ── Large day counter — the scream ───────────────────────────── */}
      <div className="flex-shrink-0 text-center w-10">
        <p
          className="font-black leading-none tabular-nums"
          style={{ fontFamily: 'Inter Tight, Inter, ui-sans-serif', fontSize: '1.5rem', color: counterColor }}
        >
          {item.daysSinceTouch}
        </p>
        <p className="text-[9px] font-semibold uppercase tracking-widest mt-0.5" style={{ color: counterColor }}>
          days
        </p>
      </div>

      {/* ── Title + context ──────────────────────────────────────────── */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-stone-900 leading-snug truncate">{item.title}</p>
        <p className="text-xs text-stone-400 mt-0.5">{item.jobContext.replace('_', ' ')}</p>
      </div>

      {/* ── Actions ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-0.5 flex-shrink-0">
        <button
          onClick={event => {
            event.stopPropagation();
            onReactivate?.();
          }}
          className="text-xs text-stone-500 hover:text-stone-900 px-2 py-1.5 rounded hover:bg-stone-100 transition-colors font-medium"
        >
          Reactivate
        </button>
        <button
          onClick={event => {
            event.stopPropagation();
            onDismiss?.();
          }}
          className="text-xs text-stone-300 hover:text-stone-500 px-2 py-1.5 rounded hover:bg-stone-100 transition-colors"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

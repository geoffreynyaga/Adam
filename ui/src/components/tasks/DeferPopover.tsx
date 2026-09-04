import { useEffect, useRef, useState } from 'react';

import { getDeferPresets, pickedDateToIso, tomorrowInputValue } from '@/lib/deferDates';

interface DeferPopoverProps {
  open: boolean;
  busy?: boolean;
  onPick: (iso: string) => void;
  onClose: () => void;
  className?: string;
}

// Chip-first defer picker. "Pick date…" reveals a native date input as the
// fallback. Click-outside and Escape close. Used by the focus carousel and the
// edit sidebar so the date semantics live in one place.
export function DeferPopover({ open, busy = false, onPick, onClose, className }: DeferPopoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [customMode, setCustomMode] = useState(false);
  const [customDate, setCustomDate] = useState('');

  useEffect(() => {
    if (!open) {
      setCustomMode(false);
      setCustomDate('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const presets = getDeferPresets();
  const minDate = tomorrowInputValue();

  function handleCustomConfirm() {
    if (!customDate) return;
    onPick(pickedDateToIso(customDate));
  }

  return (
    <div
      ref={containerRef}
      className={
        'z-20 w-[260px] rounded-xl border border-ink/10 bg-surface p-3 shadow-[0_18px_40px_-20px_rgba(42,36,64,.30)] ' +
        (className ?? '')
      }
    >
      <p className="mb-2 text-[10px] font-medium uppercase tracking-[.12em] text-mute">
        Defer until
      </p>
      <div className="flex flex-col gap-1.5">
        {presets.map(p => (
          <button
            key={p.label}
            type="button"
            disabled={busy}
            onClick={() => onPick(p.iso)}
            className="w-full rounded-lg px-3 py-2 text-left text-sm text-ink-2 hover:bg-ink/[0.05] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {p.label}
          </button>
        ))}
        {!customMode && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setCustomMode(true)}
            className="w-full rounded-lg px-3 py-2 text-left text-sm text-ink-2 hover:bg-ink/[0.05] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Pick date…
          </button>
        )}
        {customMode && (
          <div className="flex items-center gap-2 px-1 pt-1">
            <input
              type="date"
              min={minDate}
              value={customDate}
              onChange={e => setCustomDate(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-ink/15 px-2 py-1.5 text-sm focus:border-ink focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || !customDate}
              onClick={handleCustomConfirm}
              className="rounded-lg bg-ink px-3 py-1.5 text-xs text-white disabled:opacity-40"
            >
              Set
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

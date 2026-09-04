import { motion } from 'framer-motion';

import type { CaptureOutboxItem } from '@/lib/captureOutbox';

interface CaptureOutboxListProps<TPayload> {
  items: CaptureOutboxItem<TPayload>[];
  label: string;
  onRetry: (item: CaptureOutboxItem<TPayload>) => void;
  onDismiss: (id: string) => void;
}

export function CaptureOutboxList<TPayload>({
  items,
  label,
  onRetry,
  onDismiss,
}: CaptureOutboxListProps<TPayload>) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const failed = item.status === 'failed';
        return (
          <div
            key={item.id}
            className={[
              'overflow-hidden rounded-lg border bg-surface px-3 py-2.5 shadow-sm',
              failed ? 'border-red-200' : 'border-amber-100',
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-mute">
                  {failed ? `${label} failed` : `${label} processing`}
                </p>
                <p className="mt-0.5 truncate text-xs text-ink-2">{item.raw}</p>
                {item.error && <p className="mt-1 text-xs text-red-600">{item.error}</p>}
              </div>
              {failed ? (
                <div className="flex flex-shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRetry(item)}
                    className="rounded bg-ink px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Repost
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(item.id)}
                    className="text-[11px] font-medium text-mute hover:text-ink-2"
                  >
                    Clear
                  </button>
                </div>
              ) : null}
            </div>
            {!failed && (
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-amber-100">
                <motion.div
                  className="h-full w-1/3 rounded-full bg-[#D83A2E]"
                  animate={{ x: ['-120%', '320%'] }}
                  transition={{ duration: 1.25, repeat: Infinity, ease: 'easeInOut' }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

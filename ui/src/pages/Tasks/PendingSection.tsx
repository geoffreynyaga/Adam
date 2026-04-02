import { AnimatePresence, motion } from 'framer-motion';
import { JobContext, PendingCapture } from '@/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const CONTEXT_COLOR: Record<JobContext, string> = {
  canonical:        '#0EA5E9',
  precision_drones: '#10B981',
  personal:         '#8B5CF6',
};

const CONTEXT_LABEL: Record<JobContext, string> = {
  canonical:        'Job A',
  precision_drones: 'Job B',
  personal:         'Personal',
};

// ─── Animated thinking dots ───────────────────────────────────────────────────

function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-0.5 ml-1.5">
      {[0, 1, 2].map(i => (
        <motion.span
          key={i}
          className="inline-block w-1 h-1 rounded-full bg-[#D97706]"
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.22 }}
        />
      ))}
    </span>
  );
}

// ─── Single pending card ──────────────────────────────────────────────────────

function PendingCard({ capture }: { capture: PendingCapture }) {
  const { status, raw, meta } = capture;
  const ctx = meta.contextHint;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: status === 'done' ? 0.4 : 1, y: 0 }}
      exit={{ opacity: 0, y: -6, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
      transition={{ duration: 0.18 }}
      className="bg-stone-50 border border-dashed border-stone-200 rounded-lg px-3.5 py-3"
    >
      <div className="flex items-start justify-between gap-3">
        {/* Context stripe */}
        {ctx && (
          <div
            className="w-0.5 rounded-full self-stretch flex-shrink-0 mt-0.5"
            style={{ background: CONTEXT_COLOR[ctx], minHeight: '1rem' }}
          />
        )}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <p
            className="text-sm text-stone-500 leading-snug line-clamp-2"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {raw}
          </p>

          {/* Meta chips */}
          {(ctx || meta.typeHints.length > 0) && (
            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
              {ctx && (
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                  style={{
                    color: CONTEXT_COLOR[ctx],
                    background: `${CONTEXT_COLOR[ctx]}18`,
                    fontFamily: 'Inter, ui-sans-serif',
                  }}
                >
                  {CONTEXT_LABEL[ctx]}
                </span>
              )}
              {meta.typeHints.map(t => (
                <span
                  key={t}
                  className="text-[10px] font-medium text-stone-400 px-1.5 py-0.5 bg-stone-100 rounded-full"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Status badge */}
        <div className="flex-shrink-0 pt-px">
          {status === 'pending' && (
            <span
              className="text-[10px] font-bold uppercase tracking-widest text-stone-400"
              style={{ fontFamily: 'Syne, ui-sans-serif' }}
            >
              Queued
            </span>
          )}
          {status === 'processing' && (
            <span
              className="flex items-center text-[10px] font-bold uppercase tracking-widest text-[#D97706]"
              style={{ fontFamily: 'Syne, ui-sans-serif' }}
            >
              Analysing
              <ThinkingDots />
            </span>
          )}
          {status === 'done' && (
            <span
              className="text-[10px] font-bold uppercase tracking-widest text-emerald-500"
              style={{ fontFamily: 'Syne, ui-sans-serif' }}
            >
              ✓ Added
            </span>
          )}
          {status === 'failed' && (
            <span
              className="text-[10px] font-bold uppercase tracking-widest text-red-400"
              style={{ fontFamily: 'Syne, ui-sans-serif' }}
            >
              Failed
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Section ──────────────────────────────────────────────────────────────────

interface PendingSectionProps {
  captures: PendingCapture[];
}

export function PendingSection({ captures }: PendingSectionProps) {
  if (captures.length === 0) return null;

  return (
    <div className="space-y-2">
      <p
        className="text-[10px] font-bold uppercase tracking-widest text-stone-400 px-0.5"
        style={{ fontFamily: 'Syne, ui-sans-serif' }}
      >
        Pending analysis
      </p>
      <AnimatePresence mode="popLayout">
        {captures.map(c => (
          <PendingCard key={c.id} capture={c} />
        ))}
      </AnimatePresence>
    </div>
  );
}

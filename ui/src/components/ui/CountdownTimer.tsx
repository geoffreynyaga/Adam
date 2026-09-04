import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// ─── Hook ─────────────────────────────────────────────────────────────────────

interface CountdownState {
  isOverdue: boolean;
  days: number;
  hours: number;    // 0-23 only
  minutes: number;
  seconds: number;
  totalMs: number;
}

function useCountdown(deadline?: string): CountdownState | null {
  const compute = useCallback((): CountdownState | null => {
    if (!deadline) return null;
    const diff = new Date(deadline).getTime() - Date.now();
    const isOverdue = diff < 0;
    const abs = Math.abs(diff);
    const totalSeconds = Math.floor(abs / 1000);
    return {
      isOverdue,
      days:    Math.floor(totalSeconds / 86400),
      hours:   Math.floor((totalSeconds % 86400) / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
      seconds: totalSeconds % 60,
      totalMs: diff,
    };
  }, [deadline]);

  const [state, setState] = useState<CountdownState | null>(compute);

  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setState(compute()), 1000);
    return () => clearInterval(id);
  }, [deadline, compute]);

  return state;
}

// ─── Animated digit pair ──────────────────────────────────────────────────────
// Each pair (HH, MM, SS) slots in from above on change — like a departures board.

function AnimatedPair({ value, fontSize }: { value: number; fontSize: number }) {
  const str = String(value).padStart(2, '0');
  return (
    <span
      className="inline-block overflow-hidden relative"
      style={{ width: `${fontSize * 1.25}px`, height: `${fontSize * 1.3}px`, verticalAlign: 'middle' }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="absolute inset-0 flex items-center justify-center tabular-nums font-black"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace', fontSize }}
          initial={{ y: -fontSize * 0.7, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: fontSize * 0.7, opacity: 0 }}
          transition={{ duration: 0.14, ease: [0.25, 0.46, 0.45, 0.94] }}
        >
          {str}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

// ─── Separator ────────────────────────────────────────────────────────────────

function Sep({ color, fontSize }: { color: string; fontSize: number }) {
  return (
    <motion.span
      className="font-black select-none"
      style={{ color, opacity: 0.45, fontSize, fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
      animate={{ opacity: [0.3, 0.7, 0.3] }}
      transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
    >
      :
    </motion.span>
  );
}

// ─── Colour logic ─────────────────────────────────────────────────────────────

function urgencyColor(totalMs: number, isOverdue: boolean, dark: boolean): string {
  if (isOverdue)             return '#EF4444';
  if (totalMs < 30 * 60000) return '#EF4444';   // < 30 min
  if (totalMs < 2 * 3600000) return '#D97706';  // < 2 h
  return dark ? '#6B7280' : '#9CA3AF';           // calm
}

// ─── Public component ─────────────────────────────────────────────────────────

interface CountdownTimerProps {
  deadline?: string;
  /** large = NowCard (dark bg), default = UrgentTaskCard (white bg) */
  large?: boolean;
}

export function CountdownTimer({ deadline, large = false }: CountdownTimerProps) {
  const time = useCountdown(deadline);
  if (!time) return null;

  const color = urgencyColor(time.totalMs, time.isOverdue, large);
  const fs    = large ? 22 : 12;
  const labelFs = large ? 9 : 9;

  // ── Multi-day: show "Xd Yh" — no point animating seconds across days ────────
  if (time.days > 0) {
    return (
      <div className="flex items-center gap-1.5" style={{ color }}>
        {time.isOverdue && (
          <span className="font-black" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace', fontSize: fs, opacity: 0.8 }}>+</span>
        )}
        <AnimatedPair value={time.days} fontSize={fs} />
        <span style={{ fontFamily: 'Zen Kaku Gothic New', fontSize: labelFs, opacity: 0.55, fontWeight: 700 }}>d</span>
        <AnimatedPair value={time.hours} fontSize={fs} />
        <span style={{ fontFamily: 'Zen Kaku Gothic New', fontSize: labelFs, opacity: 0.55, fontWeight: 700 }}>h</span>
        <AnimatedPair value={time.minutes} fontSize={fs} />
        <span style={{ fontFamily: 'Zen Kaku Gothic New', fontSize: labelFs, opacity: 0.55, fontWeight: 700 }}>m</span>
        {large && (
          <span
            className="ml-1 font-bold uppercase tracking-widest self-end mb-0.5"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui', fontSize: labelFs, opacity: 0.55 }}
          >
            {time.isOverdue ? 'exceeded' : 'remaining'}
          </span>
        )}
      </div>
    );
  }

  // ── Same-day: full HH:MM:SS — seconds tick gives dopamine ───────────────────
  return (
    <div className="flex items-center gap-1" style={{ color }}>
      {time.isOverdue && (
        <span
          className="font-black leading-none"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace', fontSize: fs, opacity: 0.8 }}
        >
          +
        </span>
      )}

      {time.hours > 0 && (
        <>
          <AnimatedPair value={time.hours} fontSize={fs} />
          <Sep color={color} fontSize={fs} />
        </>
      )}
      <AnimatedPair value={time.minutes} fontSize={fs} />
      <Sep color={color} fontSize={fs} />
      <AnimatedPair value={time.seconds} fontSize={fs} />

      {large && (
        <span
          className="ml-2 font-bold uppercase tracking-widest self-end mb-0.5"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui', fontSize: labelFs, opacity: 0.55 }}
        >
          {time.isOverdue ? 'exceeded' : 'remaining'}
        </span>
      )}
    </div>
  );
}

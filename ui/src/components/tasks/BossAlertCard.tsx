import { useEffect, useState } from 'react';

import { Priority, getShirtSize, getThemeTier } from '@/lib/taskThemes';
import { Task } from '@/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getTagText(task: Task): string {
  return `BOSS TASK · ${task.jobContext.replace('_', ' ').toUpperCase()}`;
}

// Split title so the last word renders italic-orange.
function splitTitle(title: string): { head: string; tail: string } {
  const trimmed = title.trim().replace(/[.!?]+$/, '');
  const idx = trimmed.lastIndexOf(' ');
  if (idx === -1) return { head: '', tail: trimmed };
  return { head: trimmed.slice(0, idx + 1), tail: trimmed.slice(idx + 1) };
}

interface DeltaParts {
  d: string;
  h: string;
  m: string;
  s: string;
  exceeded: boolean;
}

function parts(deadline: string): DeltaParts {
  const target = new Date(deadline).getTime();
  const now = Date.now();
  const diff = Math.abs(target - now);
  const exceeded = now > target;
  const sec = Math.floor(diff / 1000) % 60;
  const min = Math.floor(diff / 60_000) % 60;
  const hr = Math.floor(diff / 3_600_000) % 24;
  const dy = Math.floor(diff / 86_400_000);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return { d: pad(dy), h: pad(hr), m: pad(min), s: pad(sec), exceeded };
}

function useTicker(deadline?: string): DeltaParts | null {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [deadline]);
  // tick triggers re-render; recompute on each render
  void tick;
  return deadline ? parts(deadline) : null;
}

// ─── Component ───────────────────────────────────────────────────────────────

interface BossAlertCardProps {
  task: Task;
  onFocus?: () => void;
  onClick?: () => void;
}

export function BossAlertCard({ task, onFocus, onClick }: BossAlertCardProps) {
  const tag = getTagText(task);
  const { head, tail } = splitTitle(task.title);
  const t = useTicker(task.deadline);

  return (
    <div
      className="relative isolate overflow-hidden cursor-pointer text-[#F4ECDD] p-5 sm:p-7 md:p-8 mt-2"
      style={{
        background: 'radial-gradient(120% 80% at 0% 0%, #3F3B68 0%, #2D2A4A 60%, #1A1A1A 100%)',
        borderRadius: 26,
        boxShadow: '0 30px 60px -30px rgba(31,29,56,.55), 0 0 0 1px rgba(255,255,255,.04) inset',
      }}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && onClick) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      {/* Soft breathing overlays */}
      <div
        className="boss-overlay pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(40% 40% at 90% 110%, rgba(232,84,13,.30), transparent 70%), radial-gradient(50% 50% at -10% -20%, rgba(200,182,216,.16), transparent 70%)',
        }}
        aria-hidden="true"
      />

      <div className="relative">
        {/* Tag row */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div
            className="inline-flex items-center gap-2 sm:gap-2.5 text-[9.5px] sm:text-[11px] font-medium tracking-[.12em] sm:tracking-[.16em] uppercase text-[#FFB494] whitespace-nowrap"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
          >
            <span
              className="boss-pulse inline-block w-2 h-2 rounded-full bg-primary"
              aria-hidden="true"
            />
            {tag}
          </div>
          {(() => {
            const tier = getThemeTier(task.priority as Priority);
            const TierIcon = tier.Icon;
            const shirt = getShirtSize(task.estimatedMinutes);
            return (
              <span
                className="inline-flex items-center gap-1.5 text-[10px] sm:text-[12px] tracking-[.04em] text-[#C4BBA9] whitespace-nowrap flex-shrink-0"
                style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
              >
                <TierIcon size={14} color="#C4BBA9" aria-hidden="true" />
                {tier.shortLabel}
                {shirt && <span className="opacity-70">· {shirt}</span>}
              </span>
            );
          })()}
        </div>

        {/* Body: title left, timer right */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 md:gap-8">
          <h2
            className="m-0 flex-1 min-w-0"
            style={{
              fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui',
              fontWeight: 300,
              fontSize: 'clamp(22px, 3.4vw, 44px)',
              lineHeight: 1.1,
              letterSpacing: '-0.01em',
            }}
          >
            {head}
            <em
              className="not-italic"
              style={{ fontStyle: 'italic', color: '#FFC8A8', fontWeight: 400 }}
            >
              {tail}
            </em>
            .
          </h2>

          {t && (
            <div className="flex flex-col gap-1 md:items-end md:text-right flex-shrink-0">
              <span
                className="text-[11px] uppercase tracking-[.18em] text-[#FFB494]"
                style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
              >
                {t.exceeded ? 'time exceeded' : 'time remaining'}
              </span>
              <div
                className="flex items-center gap-1.5 text-white"
                style={{
                  fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace',
                  fontSize: 'clamp(22px, 3vw, 40px)',
                  letterSpacing: '.04em',
                  lineHeight: 1,
                }}
              >
                <span>{t.d}</span>
                <span className="timer-blink text-primary -translate-y-[3px]">:</span>
                <span>{t.h}</span>
                <span className="timer-blink text-primary -translate-y-[3px]">:</span>
                <span>{t.m}</span>
                <span className="timer-blink text-primary -translate-y-[3px]">:</span>
                <span>{t.s}</span>
              </div>
              {t.exceeded && (
                <span
                  className="mt-1 text-[#FFC8A8] inline-block"
                  style={{
                    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui',
                    fontSize: 19,
                    fontWeight: 500,
                    transform: 'rotate(-1.5deg)',
                  }}
                >
                  every hour it grows another tooth.
                </span>
              )}
            </div>
          )}
        </div>

        {task.nudge && (
          <p
            className="mt-4 text-[#C4BBA9] text-[13px] leading-snug italic"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            {task.nudge}
          </p>
        )}

        {/* Attack CTA */}
        <button
          onClick={(event) => {
            event.stopPropagation();
            onFocus?.();
          }}
          className="group relative w-full overflow-hidden flex items-center justify-between gap-2.5 sm:gap-3.5 mt-5 sm:mt-6 px-4 sm:px-6 py-3 sm:py-4 rounded-2xl text-white text-[13.5px] sm:text-[15.5px] font-medium transition-[transform,box-shadow] duration-300 hover:-translate-y-px"
          style={{
            background: '#D83A2E',
            boxShadow: '0 14px 30px -14px rgba(232,84,13,.65)',
          }}
        >
          <span className="flex items-center gap-3">
            <span
              className="px-2.5 py-1 rounded-full text-[11px] tracking-[.1em] bg-surface"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
            >
              25 MIN
            </span>
            <span>Attack this villain</span>
          </span>
          <span
            className="text-[22px] leading-none transition-transform duration-200 group-hover:translate-x-1"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            →
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-y-1/2 -inset-x-1/2 -translate-x-full transition-transform duration-1000 group-hover:translate-x-full"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.20), transparent)',
            }}
          />
        </button>
      </div>
    </div>
  );
}

import type { DistractionType, Task } from '@/types';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import {
  createDistraction,
  createSession,
  endSession,
  fetchRemaining,
  parseSessionText,
  patchSessionNotes,
} from '@/api/focus.api';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button';
import { CircularTimer } from '@/components/focus/CircularTimer';
import { DistractionPicker } from '@/components/focus/DistractionPicker';
import { MoodCheckInCard } from '@/components/mood/MoodCheckInCard';

const DEFAULT_MINUTES = 25;

export function TimerActive() {
  const location = useLocation();
  const navigate = useNavigate();
  const task = (location.state as { task: Task } | null)?.task;

  const [plannedSeconds, setPlannedSeconds] = useState(DEFAULT_MINUTES * 60);
  const [remaining, setRemaining] = useState(DEFAULT_MINUTES * 60);
  const [priorElapsedSeconds, setPriorElapsedSeconds] = useState(0);
  const [priorSessionCount, setPriorSessionCount] = useState(0);

  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);

  // API session state
  const sessionIdRef = useRef<number | null>(null);
  const startedAtRef = useRef<number | null>(null); // ms timestamp
  const elapsedBeforePauseRef = useRef(0); // seconds accumulated before current pause

  // Distraction counts for display (API call is the source of truth)
  const [distractionCounts, setDistractionCounts] = useState<Partial<Record<DistractionType, number>>>({});

  // Notes
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [parsePending, setParsePending] = useState(false);
  const [parseResult, setParseResult] = useState<string | null>(null);

  // Mid-session mood sheet
  const [moodSheetOpen, setMoodSheetOpen] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!task) navigate('/ui/focus/', { replace: true });
  }, [task, navigate]);

  // Fetch the remaining budget for this task on mount
  useEffect(() => {
    if (!task) return;
    fetchRemaining(parseInt(task.id))
      .then(data => {
        const seconds = data.remaining_minutes * 60;
        setPlannedSeconds(seconds);
        setRemaining(seconds);
        setPriorElapsedSeconds(data.prior_elapsed_seconds);
        setPriorSessionCount(data.prior_session_count);
      })
      .catch(() => {
        // Fallback to task estimate if the API call fails
        const seconds = (task.estimatedMinutes || DEFAULT_MINUTES) * 60;
        setPlannedSeconds(seconds);
        setRemaining(seconds);
      });
  }, [task]);

  useEffect(() => {
    if (running) {
      startedAtRef.current = Date.now() - elapsedBeforePauseRef.current * 1000;
      intervalRef.current = setInterval(() => {
        setRemaining(r => {
          if (r <= 1) {
            clearInterval(intervalRef.current!);
            handleNaturalComplete();
            return 0;
          }
          return r - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        // Snapshot elapsed time so it survives resume
        if (startedAtRef.current !== null) {
          elapsedBeforePauseRef.current = Math.floor((Date.now() - startedAtRef.current) / 1000);
        }
      }
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  function computeElapsedSeconds(): number {
    if (startedAtRef.current === null) return 0;
    return Math.floor((Date.now() - startedAtRef.current) / 1000);
  }

  function computeAtSeconds(): number {
    if (startedAtRef.current === null) return 0;
    return Math.floor((Date.now() - startedAtRef.current) / 1000);
  }

  async function handleStart() {
    if (!task) return;
    setStarted(true);
    setRunning(true);

    try {
      const session = await createSession({
        kind: 'task',
        task: parseInt(task.id),
        planned_minutes: Math.round(plannedSeconds / 60),
        source: 'manual',
      });
      sessionIdRef.current = session.id;
      startedAtRef.current = Date.now();
    } catch {
      // Session creation failed - timer runs client-side only
      console.warn('[focus] session creation failed, timer continues client-side');
    }
  }

  async function handleNaturalComplete() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    const elapsed = computeElapsedSeconds();

    if (sessionIdRef.current !== null) {
      try {
        await endSession(sessionIdRef.current, {
          status: 'completed',
          elapsed_seconds: elapsed,
          notes: notes.trim() || undefined,
        });
      } catch {
        console.warn('[focus] endSession failed');
      }
    }

    navigate('../complete/', {
      state: {
        task,
        distractionCounts,
        elapsedMinutes: Math.round(elapsed / 60),
        status: 'completed',
        sessionId: sessionIdRef.current,
      },
    });
  }

  async function handleEndEarly() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    const elapsed = computeElapsedSeconds();

    if (sessionIdRef.current !== null) {
      try {
        await endSession(sessionIdRef.current, {
          status: 'ended_early',
          elapsed_seconds: elapsed,
          notes: notes.trim() || undefined,
        });
      } catch {
        console.warn('[focus] endSession failed');
      }
    }

    navigate('../complete/', {
      state: {
        task,
        distractionCounts,
        elapsedMinutes: Math.round(elapsed / 60),
        status: 'ended_early',
        sessionId: sessionIdRef.current,
      },
    });
  }

  async function logDistraction(type: DistractionType) {
    setDistractionCounts(prev => ({ ...prev, [type]: (prev[type] ?? 0) + 1 }));

    if (sessionIdRef.current !== null) {
      try {
        await createDistraction(sessionIdRef.current, {
          type,
          at_seconds: computeAtSeconds(),
        });
      } catch {
        console.warn('[focus] createDistraction failed');
      }
    }
  }

  function handleNotesBlur() {
    if (sessionIdRef.current !== null && notes.trim()) {
      patchSessionNotes(sessionIdRef.current, notes).catch(() => {
        console.warn('[focus] patchSessionNotes failed');
      });
    }
  }

  async function handleParseNotes() {
    if (sessionIdRef.current === null || !notes.trim()) return;
    setParsePending(true);
    setParseResult(null);
    try {
      const res = await parseSessionText(sessionIdRef.current, notes, computeAtSeconds());
      const count = res.actions.length;
      setParseResult(count === 0 ? 'Nothing to parse' : `Parsed ${count} event${count !== 1 ? 's' : ''}`);
      setNotes('');
    } catch {
      setParseResult('Parse failed');
    } finally {
      setParsePending(false);
    }
  }

  const totalDistractions = Object.values(distractionCounts).reduce((s, c) => s + c, 0);
  const priorMinutes = Math.floor(priorElapsedSeconds / 60);
  const budgetMinutes = Math.round(plannedSeconds / 60);

  if (!task) return null;

  return (
    <div className="flex flex-col items-center py-8 gap-6 max-w-sm mx-auto">
      <div className="text-center">
        <p className="text-sm font-medium text-stone-800 mb-0.5">{task.title}</p>
        <span className="text-xs text-stone-400 font-medium">{task.jobContext.replace('_', ' ')}</span>
      </div>

      {priorElapsedSeconds > 0 && (
        <p className="text-xs text-stone-400 -mt-3">
          You've already focused {priorMinutes}m on this. {budgetMinutes}m left in the budget.
        </p>
      )}

      {/* Mood check-in pill */}
      {started && (
        <div className="flex justify-end w-full -mb-2">
          <button
            onClick={() => setMoodSheetOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1 text-xs text-stone-500 border border-stone-200 rounded-full hover:border-stone-300 hover:bg-stone-50 transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            </svg>
            Mood
          </button>
        </div>
      )}

      <CircularTimer totalSeconds={plannedSeconds} remainingSeconds={remaining} size={220} />

      {totalDistractions > 0 && (
        <p className="text-xs text-stone-400">
          {totalDistractions} distraction{totalDistractions !== 1 ? 's' : ''} logged
        </p>
      )}

      <DistractionPicker onLog={logDistraction} />

      {/* Notes input */}
      {started && (
        <div className="w-full">
          {!notesOpen ? (
            <button
              onClick={() => setNotesOpen(true)}
              className="text-xs text-stone-400 hover:text-stone-600 transition-colors"
            >
              + Add a note
            </button>
          ) : (
            <div className="space-y-1.5">
              <div className="relative">
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  onBlur={handleNotesBlur}
                  placeholder="Anything worth remembering about this block?"
                  rows={1}
                  style={{ maxHeight: '4.5rem', resize: 'none', overflow: 'auto', fieldSizing: 'content' } as React.CSSProperties}
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 pr-9 text-xs text-stone-700 outline-none focus:border-stone-400"
                />
                {notes.trim() && (
                  <button
                    onClick={handleParseNotes}
                    disabled={parsePending}
                    title="Parse with Sonnet"
                    className="absolute right-2 top-2 text-stone-400 hover:text-stone-700 disabled:opacity-40 transition-colors"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 4V2" /><path d="M15 16v-2" /><path d="M8 9h2" /><path d="M20 9h2" /><path d="M17.8 11.8 19 13" /><path d="M15 9h0" /><path d="M17.8 6.2 19 5" /><path d="M3 21l9-9" /><path d="M12.2 6.2 11 5" />
                    </svg>
                  </button>
                )}
              </div>
              {parseResult && (
                <p className="text-[11px] text-stone-400">{parseResult}</p>
              )}
            </div>
          )}
        </div>
      )}

      {!started ? (
        <Button variant="primary" size="sm" className="w-full" onClick={handleStart}>
          Start
        </Button>
      ) : (
        <div className="flex gap-3 w-full">
          <Button
            variant="ghost"
            size="sm"
            className="flex-1"
            onClick={() => setRunning(r => !r)}
          >
            {running ? 'Pause' : 'Resume'}
          </Button>
          <Button variant="secondary" size="sm" className="flex-1" onClick={handleEndEarly}>
            End early
          </Button>
        </div>
      )}

      {/* Mid-session mood check-in sheet */}
      <Sheet open={moodSheetOpen} onOpenChange={setMoodSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-xl p-0">
          <MoodCheckInCard
            focusSessionId={sessionIdRef.current ?? undefined}
            role="during"
            sourceKind="focus_session_ui"
            initialState="form"
            onSaved={() => setMoodSheetOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}


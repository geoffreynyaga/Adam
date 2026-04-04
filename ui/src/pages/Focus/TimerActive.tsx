import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CircularTimer } from '@/components/focus/CircularTimer';
import { DistractionPicker } from '@/components/focus/DistractionPicker';
import { Button } from '@/components/ui/Button';
import { JobContextLabel } from '@/components/ui/JobContextLabel';
import type { DistractionLog, DistractionType, Task } from '@/types';

const DEFAULT_MINUTES = 25;

export function TimerActive() {
  const location = useLocation();
  const navigate = useNavigate();
  const task = (location.state as { task: Task } | null)?.task;

  const totalSeconds = (task?.estimatedMinutes || DEFAULT_MINUTES) * 60;
  const [remaining, setRemaining] = useState(totalSeconds);
  const [running, setRunning] = useState(false); // wait for user to press Start
  const [started, setStarted] = useState(false);
  const [distractions, setDistractions] = useState<DistractionLog[]>([]);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Guard: no task in state → back to selection
  useEffect(() => {
    if (!task) navigate('/ui/focus/', { replace: true });
  }, [task, navigate]);

  useEffect(() => {
    if (running && remaining > 0) {
      intervalRef.current = setInterval(() => {
        setRemaining(r => {
          if (r <= 1) {
            clearInterval(intervalRef.current!);
            navigate('../complete/', {
              state: { task, distractions, elapsedMinutes: Math.round(totalSeconds / 60), status: 'completed' },
            });
            return 0;
          }
          return r - 1;
        });
      }, 1000);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  function logDistraction(type: DistractionType) {
    setDistractions(prev => {
      const existing = prev.find(d => d.type === type);
      if (existing) return prev.map(d => d.type === type ? { ...d, count: d.count + 1 } : d);
      return [...prev, { type, count: 1 }];
    });
  }

  function handleStart() {
    setStarted(true);
    setRunning(true);
  }

  function handleEndEarly() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    const elapsed = Math.round((totalSeconds - remaining) / 60);
    navigate('../complete/', { state: { task, distractions, elapsedMinutes: elapsed, status: 'ended_early' } });
  }

  const totalDistractions = distractions.reduce((s, d) => s + d.count, 0);

  if (!task) return null;

  return (
    <div className="flex flex-col items-center py-8 gap-6 max-w-sm mx-auto">
      <div className="text-center">
        <p className="text-sm font-medium text-stone-800 mb-0.5">{task.title}</p>
        <JobContextLabel context={task.jobContext} />
      </div>

      <CircularTimer totalSeconds={totalSeconds} remainingSeconds={remaining} size={220} />

      {totalDistractions > 0 && (
        <p className="text-xs text-stone-400">
          {totalDistractions} distraction{totalDistractions !== 1 ? 's' : ''} logged
        </p>
      )}

      <DistractionPicker onLog={logDistraction} />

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
    </div>
  );
}

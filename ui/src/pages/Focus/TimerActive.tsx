import { useState, useEffect, useRef } from 'react';
import { Task, DistractionType, DistractionLog } from '@/types';
import { CircularTimer } from '@/components/focus/CircularTimer';
import { DistractionPicker } from '@/components/focus/DistractionPicker';
import { Button } from '@/components/ui/Button';
import { JobContextLabel } from '@/components/ui/JobContextLabel';

interface TimerActiveProps {
  task: Task;
  onComplete: (distractions: DistractionLog[], elapsedMinutes: number) => void;
  onEndEarly: (distractions: DistractionLog[], elapsedMinutes: number) => void;
}

export function TimerActive({ task, onComplete, onEndEarly }: TimerActiveProps) {
  const totalSeconds = task.estimatedMinutes * 60;
  const [remaining, setRemaining] = useState(totalSeconds);
  const [running, setRunning] = useState(true);
  const [distractions, setDistractions] = useState<DistractionLog[]>([]);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (running && remaining > 0) {
      intervalRef.current = setInterval(() => {
        setRemaining(r => {
          if (r <= 1) {
            clearInterval(intervalRef.current!);
            const elapsed = Math.round((totalSeconds - 0) / 60);
            onComplete(distractions, elapsed);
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

  const elapsed = Math.round((totalSeconds - remaining) / 60);
  const totalDistractions = distractions.reduce((s, d) => s + d.count, 0);

  return (
    <div className="flex flex-col items-center py-8 gap-6 max-w-sm mx-auto">
      <div className="text-center">
        <p className="text-sm font-medium text-stone-800 mb-0.5">{task.title}</p>
        <JobContextLabel context={task.jobContext} />
      </div>

      <CircularTimer totalSeconds={totalSeconds} remainingSeconds={remaining} size={220} />

      {totalDistractions > 0 && (
        <p className="text-xs text-stone-400">{totalDistractions} distraction{totalDistractions !== 1 ? 's' : ''} logged</p>
      )}

      <DistractionPicker onLog={logDistraction} />

      <div className="flex gap-3 w-full">
        <Button
          variant="ghost"
          size="sm"
          className="flex-1"
          onClick={() => setRunning(r => !r)}
        >
          {running ? 'Pause' : 'Resume'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="flex-1"
          onClick={() => onEndEarly(distractions, elapsed)}
        >
          End early
        </Button>
      </div>
    </div>
  );
}

import { useLocation, useNavigate } from 'react-router-dom';
import { SessionReportCard } from '@/components/focus/SessionReportCard';
import { DUMMY_FOCUS_SESSION } from '@/data/dummy';
import type { DistractionLog, Task } from '@/types';

interface SessionState {
  task: Task;
  distractions: DistractionLog[];
  elapsedMinutes: number;
  status: 'completed' | 'ended_early';
}

export function SessionComplete() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as SessionState | null;

  // Guard: if someone lands here directly with no state, go back to selection
  if (!state?.task) {
    navigate('/ui/focus/', { replace: true });
    return null;
  }

  const { task, distractions, elapsedMinutes, status } = state;

  return (
    <SessionReportCard
      session={{
        ...DUMMY_FOCUS_SESSION,
        distractions,
        actualMinutes: elapsedMinutes,
        status,
      }}
      taskTitle={task.title}
      onDone={() => navigate('/ui/focus/', { replace: true })}
    />
  );
}

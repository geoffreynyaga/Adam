import { useState } from 'react';
import { Task, DistractionLog, FocusStep } from '@/types';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { VillainSelection } from './VillainSelection';
import { TimerActive } from './TimerActive';
import { SessionReportCard } from '@/components/focus/SessionReportCard';
import { DUMMY_FOCUS_SESSION } from '@/data/dummy';

export function Focus() {
  const [step, setStep] = useState<FocusStep>('select');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [sessionResult, setSessionResult] = useState<{
    distractions: DistractionLog[];
    elapsedMinutes: number;
    status: 'completed' | 'ended_early';
  } | null>(null);

  function handleSelect(task: Task) {
    setSelectedTask(task);
    setStep('active');
  }

  function handleComplete(distractions: DistractionLog[], elapsedMinutes: number) {
    setSessionResult({ distractions, elapsedMinutes, status: 'completed' });
    setStep('complete');
  }

  function handleEndEarly(distractions: DistractionLog[], elapsedMinutes: number) {
    setSessionResult({ distractions, elapsedMinutes, status: 'ended_early' });
    setStep('complete');
  }

  function handleDone() {
    setStep('select');
    setSelectedTask(null);
    setSessionResult(null);
  }

  return (
    <PageWrapper title="Focus" subtitle="One thing at a time.">
      {step === 'select' && <VillainSelection onSelect={handleSelect} />}
      {step === 'active' && selectedTask && (
        <TimerActive task={selectedTask} onComplete={handleComplete} onEndEarly={handleEndEarly} />
      )}
      {step === 'complete' && selectedTask && (
        <SessionReportCard
          session={{
            ...DUMMY_FOCUS_SESSION,
            distractions: sessionResult?.distractions ?? [],
            actualMinutes: sessionResult?.elapsedMinutes ?? 0,
            status: sessionResult?.status ?? 'completed',
          }}
          taskTitle={selectedTask.title}
          onDone={handleDone}
        />
      )}
    </PageWrapper>
  );
}

import { JobContext, PendingCapture, Task, TaskSource, TaskStatus } from '@/types';
import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { getTasks } from '@/api/tasks.api';
import { Button } from '@/components/ui/Button';
import { NewTaskPanel } from '@/components/tasks/NewTaskPanel';
import { CaptureInput, CapturePayload } from './CaptureInput';
import { FilterBar } from './FilterBar';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { PendingSection } from './PendingSection';
import { TaskCard } from '@/components/tasks/TaskCard';
import { TaskEmptyState } from './TaskEmptyState';

// ─── Simulated LLM parse ──────────────────────────────────────────────────────
// Stand-in for: raw text + metadata → Claude tool call → structured Task JSON.
// contextHint from pills/commands takes priority over keyword detection.

function simulateLLMCapture(payload: CapturePayload, captureId: string): Task {
  const { raw, meta } = payload;
  const lower = raw.toLowerCase();

  let jobContext: JobContext;
  if (meta.contextHint) {
    jobContext = meta.contextHint;
  } else {
    const canonicalScore = ['pr', 'github', 'doc', 'code', 'review', 'sprint', 'bug', 'mattermost', 'issue']
      .filter(k => lower.includes(k)).length;
    const dronesScore = ['drone', 'flight', 'compliance', 'partner', 'proposal', 'tender', 'survey', 'kcaa']
      .filter(k => lower.includes(k)).length;
    jobContext = canonicalScore > dronesScore ? 'canonical'
      : dronesScore > canonicalScore ? 'precision_drones'
      : 'personal';
  }

  const source: TaskSource =
    lower.includes('github') || lower.includes('pr') ? 'github'
    : lower.includes('email') || lower.includes('gmail') ? 'gmail'
    : lower.includes('call') || lower.includes('meet') ? 'meet'
    : 'manual';

  const isUrgent = ['urgent', 'asap', 'today', 'critical', 'now', 'immediately'].some(k => lower.includes(k));

  const firstLine = raw.split(/[\n.!?]/)[0].trim();
  const title = firstLine.length > 80 ? firstLine.slice(0, 77) + '…' : firstLine;

  return {
    id: `cap_${captureId}`,
    title: title || raw.slice(0, 80),
    priority: isUrgent ? 4 : 3,
    jobContext,
    source,
    tags: meta.typeHints.map(t => t.toLowerCase().replace(/\s+/g, '-')),
    villainLevel: 'normal',
    estimatedMinutes: 30,
    status: 'active',
    progress: 0,
    createdAt: new Date().toISOString(),
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Tasks() {
  const { data: apiTasks = [] } = useQuery({
    queryKey: ['tasks', 'all'],
    queryFn: () => getTasks('all'),
  });
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [pendingCaptures, setPendingCaptures] = useState<PendingCapture[]>([]);
  const [activeContext, setActiveContext] = useState<JobContext | 'all'>('all');
  const [activeStatus, setActiveStatus] = useState<TaskStatus | 'all'>('active');

  const handleCapture = useCallback((payload: CapturePayload) => {
    const id = String(Date.now());
    const capture: PendingCapture = {
      id,
      raw: payload.raw,
      meta: payload.meta,
      capturedAt: new Date().toISOString(),
      status: 'pending',
    };

    setPendingCaptures(prev => [capture, ...prev]);

    // Simulated pipeline:
    // 700ms  → LLM picks up job       (pending → processing)
    // 2800ms → structured JSON back   (processing → done, task inserted)
    // 4800ms → card clears from queue

    setTimeout(() => {
      setPendingCaptures(prev =>
        prev.map(c => c.id === id ? { ...c, status: 'processing' } : c)
      );
    }, 700);

    setTimeout(() => {
      setPendingCaptures(prev =>
        prev.map(c => c.id === id ? { ...c, status: 'done' } : c)
      );
    }, 2800);

    setTimeout(() => {
      setPendingCaptures(prev => prev.filter(c => c.id !== id));
    }, 4800);
  }, []);

  const filtered = apiTasks.filter(t => {
    const ctxMatch = activeContext === 'all' || t.jobContext === activeContext;
    const statusMatch = activeStatus === 'all' || t.status === activeStatus;
    return ctxMatch && statusMatch;
  });

  return (
    <>
    <PageWrapper
      title="Tasks"
      subtitle={`${filtered.length} task${filtered.length !== 1 ? 's' : ''}`}
      action={<Button size="sm" onClick={() => setNewTaskOpen(true)}>+ New task</Button>}
    >
      <div className="space-y-4">
        <CaptureInput onCapture={handleCapture} />

        <FilterBar
          activeContext={activeContext}
          activeStatus={activeStatus}
          onContextChange={setActiveContext}
          onStatusChange={setActiveStatus}
        />

        <PendingSection captures={pendingCaptures} />

        {filtered.length === 0 ? (
          <TaskEmptyState />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {filtered.map(task => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        )}
      </div>
    </PageWrapper>

    <NewTaskPanel open={newTaskOpen} onClose={() => setNewTaskOpen(false)} />
    </>
  );
}

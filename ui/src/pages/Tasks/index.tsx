import { CaptureInput, CapturePayload } from './CaptureInput';
import { JobContext, Task, TaskStatus } from '@/types';
import { ProcessCaptureResponse, processCapture } from '@/api/capture.api';

import { Button } from '@/components/ui/Button';
import { CapturePreviewList } from '@/components/tasks/CapturePreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { FilterBar } from './FilterBar';
import { NewTaskPanel } from '@/components/tasks/NewTaskPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { TaskCard } from '@/components/tasks/TaskCard';
import { TaskEmptyState } from './TaskEmptyState';
import { getJobContexts } from '@/api/contexts.api';
import { getTasks } from '@/api/tasks.api';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

// ─── LocalStorage helpers ─────────────────────────────────────────────────────

const CAPTURE_CACHE_KEY = 'adam:capture_result';

function loadCaptureCache(): ProcessCaptureResponse | null {
  try {
    const raw = localStorage.getItem(CAPTURE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as ProcessCaptureResponse) : null;
  } catch {
    return null;
  }
}

function saveCaptureCache(result: ProcessCaptureResponse | null) {
  try {
    if (result) {
      localStorage.setItem(CAPTURE_CACHE_KEY, JSON.stringify(result));
    } else {
      localStorage.removeItem(CAPTURE_CACHE_KEY);
    }
  } catch {
    // localStorage full or unavailable — silent fail
  }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Tasks() {
  const { data: apiTasks = [] } = useQuery({
    queryKey: ['tasks', 'all'],
    queryFn: () => getTasks('all'),
  });
  const { data: jobContexts = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [activeContext, setActiveContext] = useState<JobContext | 'all'>('all');
  const [activeStatus, setActiveStatus] = useState<TaskStatus | 'all'>('active');

  // ── Capture pipeline state ──────────────────────────────────────────────────
  const [captureProcessing, setCaptureProcessing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  // Initialise from localStorage so pending previews survive a page refresh / tab close
  const [captureResult, setCaptureResult] = useState<ProcessCaptureResponse | null>(loadCaptureCache);

  function updateCaptureResult(result: ProcessCaptureResponse | null) {
    setCaptureResult(result);
    saveCaptureCache(result);
  }

  const handleCapture = async (payload: CapturePayload) => {
    const jobContext = payload.meta.contextHint ?? 'personal';
    const requestBody = { raw: payload.raw, job_context: jobContext };
    setCaptureProcessing(true);
    setCaptureError(null);
    updateCaptureResult(null);

    try {
      const result = await processCapture(requestBody.raw, requestBody.job_context);
      updateCaptureResult(result);
    } catch (err: unknown) {
      // err.message is the `error` / `detail` value extracted from the JSON response
      // by handleResponse in utils.ts — never a raw traceback
      setCaptureError(err instanceof Error ? err.message : 'Capture failed. Try again.');
    } finally {
      setCaptureProcessing(false);
    }
  };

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

        {/* Processing indicator */}
        {captureProcessing && (
          <div className="flex items-center gap-2 px-4 py-3 border border-orange-100 rounded-lg bg-orange-50">
            <span className="flex-shrink-0 w-3 h-3 bg-orange-400 rounded-full animate-pulse" />
            <span className="text-sm text-orange-700">Processing with AI…</span>
          </div>
        )}

        {/* Error */}
        {captureError && (
          <div className="px-4 py-3 border border-red-100 rounded-lg bg-red-50">
            <p className="text-sm text-red-700">{captureError}</p>
          </div>
        )}

        {/* Preview */}
        {captureResult && (
          <CapturePreviewList
            previews={captureResult.previews}
            raw={captureResult.raw}
            job_context={captureResult.job_context as JobContext}
            onAllDismissed={() => updateCaptureResult(null)}
            onPreviewDismissed={remaining =>
              updateCaptureResult({ ...captureResult, previews: remaining })
            }
          />
        )}

        <FilterBar
          activeContext={activeContext}
          activeStatus={activeStatus}
          onContextChange={setActiveContext}
          onStatusChange={setActiveStatus}
          jobContexts={jobContexts}
          contextsLoading={contextsLoading}
        />

        {filtered.length === 0 ? (
          <TaskEmptyState />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {filtered.map(task => (
              <TaskCard key={task.id} task={task} onClick={() => setEditingTask(task)} />
            ))}
          </div>
        )}
      </div>
    </PageWrapper>

    <NewTaskPanel open={newTaskOpen} onClose={() => setNewTaskOpen(false)} />
    <EditTaskPanel task={editingTask} onClose={() => setEditingTask(null)} />
    </>
  );
}

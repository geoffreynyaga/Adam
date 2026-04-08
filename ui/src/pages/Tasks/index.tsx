import { CaptureInput, CapturePayload } from './CaptureInput';
import { ProcessCaptureResponse, processCapture } from '@/api/capture.api';
import { ApiError } from '@/api/utils';

import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { CapturePreviewList } from '@/components/tasks/CapturePreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { NewTaskPanel } from '@/components/tasks/NewTaskPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { TaskTable } from '@/components/tasks/TaskTable';
import { TaskEmptyState } from './TaskEmptyState';
import { JobContext, Task } from '@/types';
import { getJobContexts } from '@/api/contexts.api';
import { getTasks } from '@/api/tasks.api';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

// ─── Error types ──────────────────────────────────────────────────────────────

interface CaptureErrorState {
  message: string;
  debug?: {
    exception?: string;
    status_code?: number;
    message?: string;
    payload?: { raw: string; job_context: string };
  };
}

// ─── Debug panel ─────────────────────────────────────────────────────────────

function CaptureErrorPanel({ error, onDismiss }: { error: CaptureErrorState; onDismiss: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const hasDebug = !!error.debug;

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="flex items-start gap-2 min-w-0">
          <span className="mt-0.5 flex-shrink-0 text-red-500">⚠</span>
          <div className="min-w-0">
            <p className="text-sm text-red-700">{error.message} Your text has been kept.</p>
            {hasDebug && (
              <button
                onClick={() => setExpanded(v => !v)}
                className="mt-1 text-xs text-red-500 hover:text-red-700 transition-colors"
              >
                {expanded ? 'Hide details ▴' : 'Show details ▾'}
              </button>
            )}
          </div>
        </div>
        <button onClick={onDismiss} className="flex-shrink-0 text-red-400 hover:text-red-600 transition-colors text-lg leading-none">×</button>
      </div>

      <AnimatePresence>
        {expanded && error.debug && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <div className="border-t border-red-200 bg-red-100/60 px-4 py-3 font-mono text-xs text-red-800 space-y-1">
              {error.debug.exception && (
                <p><span className="font-bold">{error.debug.exception}</span>{error.debug.status_code ? ` (${error.debug.status_code})` : ''}</p>
              )}
              {error.debug.message && <p className="text-red-700">{error.debug.message}</p>}
              {error.debug.payload && (
                <div className="mt-2 space-y-0.5">
                  <p className="text-red-500 font-sans text-[10px] uppercase tracking-wider">Payload sent</p>
                  <p>job_context: {error.debug.payload.job_context}</p>
                  <p>raw: "{error.debug.payload.raw.slice(0, 120)}{error.debug.payload.raw.length > 120 ? '…' : ''}"</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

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
  const { data: apiTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => getTasks(),
  });
  const { data: jobContexts = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [visibleTaskCount, setVisibleTaskCount] = useState(apiTasks.length);

  // ── Capture pipeline state ──────────────────────────────────────────────────
  const [captureProcessing, setCaptureProcessing] = useState(false);
  const [captureError, setCaptureError] = useState<CaptureErrorState | null>(null);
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
      const message = err instanceof Error ? err.message : 'Capture failed. Try again.';
      const debug = err instanceof ApiError ? err.debug : undefined;
      setCaptureError({ message, debug });
      throw err; // re-throw so CaptureInput keeps the text
    } finally {
      setCaptureProcessing(false);
    }
  };

  return (
    <>
    <PageWrapper
      title="Tasks"
      subtitle={`${visibleTaskCount} visible of ${apiTasks.length} task${apiTasks.length !== 1 ? 's' : ''}`}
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
          <CaptureErrorPanel
            error={captureError}
            onDismiss={() => setCaptureError(null)}
          />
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

        {tasksLoading || apiTasks.length === 0 ? (
          <TaskEmptyState loading={tasksLoading} />
        ) : (
          <TaskTable
            tasks={apiTasks}
            jobContexts={jobContexts}
            contextsLoading={contextsLoading}
            onTaskClick={setEditingTask}
            onVisibleCountChange={setVisibleTaskCount}
          />
        )}
      </div>
    </PageWrapper>

    <NewTaskPanel open={newTaskOpen} onClose={() => setNewTaskOpen(false)} />
    <EditTaskPanel task={editingTask} onClose={() => setEditingTask(null)} />
    </>
  );
}

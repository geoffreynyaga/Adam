import { CaptureInput, CapturePayload } from './CaptureInput';
import { ProcessCaptureResponse, processCapture } from '@/api/capture.api';
import { ApiError } from '@/api/utils';

import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { CaptureOutboxList } from '@/components/capture/CaptureOutboxList';
import { CapturePreviewList } from '@/components/tasks/CapturePreview';
import { EditTaskPanel } from '@/components/tasks/EditTaskPanel';
import { MissionBoard } from '@/components/tasks/MissionBoard';
import { NewTaskPanel } from '@/components/tasks/NewTaskPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { ProjectDrawer } from '@/components/tasks/ProjectDrawer';
import { TaskEmptyState } from './TaskEmptyState';
import { JobContext, Task } from '@/types';
import { getJobContexts } from '@/api/contexts.api';
import { getDeferredTasks, getTask, getTasks } from '@/api/tasks.api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CaptureOutboxItem,
  loadCaptureOutbox,
  makeCaptureOutboxId,
  saveCaptureOutbox,
} from '@/lib/captureOutbox';

// ─── Processing phrases ───────────────────────────────────────────────────────

const PROCESSING_PHRASES = [
  // multi-word
  'Summoning executive function…',
  'Bribing the prefrontal cortex…',
  'Untangling the chaos…',
  'Asking the AI nicely…',
  'Converting anxiety into tasks…',
  'Defeating villains in the background…',
  'Parsing your brain dump…',
  'Consulting the oracle…',
  'Making sense of the madness…',
  'Wrangling your thoughts…',
  'Negotiating with entropy…',
  'Teaching robots to care…',
  'Yelling at the neurons…',
  'Reverse-engineering your vibes…',
  'Turning chaos into checklist…',
  'Feeding the hamster wheel…',
  'Decoding your inner monologue…',
  'Stealing five minutes of focus…',
  'Herding the dopamine…',
  'Pretending this is easy…',
  'Running it by the board…',
  'Making it someone else\'s problem…',
  'Outsourcing the thinking…',
  'Reticulating splines…',
  'Loading your executive suite…',
  'Convincing AI to behave…',
  'Counting to three very slowly…',
  'Asking a smarter version of you…',
  'Reading between the panic…',
  'Filing things under "somehow"…',
  // one-word
  'Thinking…',
  'Scheming…',
  'Plotting…',
  'Vibing…',
  'Cogitating…',
  'Conjuring…',
  'Calibrating…',
  'Synthesising…',
  'Hallucinating…',
  'Deciding…',
  'Overthinking…',
  'Caffeinating…',
];

function useProcessingPhrase(active: boolean) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * PROCESSING_PHRASES.length));
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setIndex(i => {
        let next = Math.floor(Math.random() * PROCESSING_PHRASES.length);
        while (next === i) next = Math.floor(Math.random() * PROCESSING_PHRASES.length);
        return next;
      });
    }, 2200);
    return () => clearInterval(id);
  }, [active]);
  return PROCESSING_PHRASES[index];
}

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
    <div className="overflow-hidden border border-red-200 rounded-lg bg-red-50">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="flex items-start min-w-0 gap-2">
          <span className="mt-0.5 flex-shrink-0 text-red-500">⚠</span>
          <div className="min-w-0">
            <p className="text-sm text-red-700">{error.message} Your text has been kept.</p>
            {hasDebug && (
              <button
                onClick={() => setExpanded(v => !v)}
                className="mt-1 text-xs text-red-500 transition-colors hover:text-red-700"
              >
                {expanded ? 'Hide details ▴' : 'Show details ▾'}
              </button>
            )}
          </div>
        </div>
        <button onClick={onDismiss} className="flex-shrink-0 text-lg leading-none text-red-400 transition-colors hover:text-red-600">×</button>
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
            <div className="px-4 py-3 space-y-1 font-mono text-xs text-red-800 border-t border-red-200 bg-red-100/60">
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
const CAPTURE_OUTBOX_KEY = 'adam:task_capture_outbox';

interface TaskCaptureOutboxPayload {
  raw: string;
  job_context: JobContext;
}

function loadCaptureCache(): ProcessCaptureResponse[] {
  try {
    const raw = localStorage.getItem(CAPTURE_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as ProcessCaptureResponse[];
    return parsed ? [parsed as ProcessCaptureResponse] : [];
  } catch {
    return [];
  }
}

function saveCaptureCache(results: ProcessCaptureResponse[]) {
  try {
    if (results.length > 0) {
      localStorage.setItem(CAPTURE_CACHE_KEY, JSON.stringify(results));
    } else {
      localStorage.removeItem(CAPTURE_CACHE_KEY);
    }
  } catch {
    // localStorage full or unavailable — silent fail
  }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Tasks() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'active' | 'deferred'>('active');
  const { data: apiTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks', viewMode],
    queryFn: () => (viewMode === 'deferred' ? getDeferredTasks() : getTasks()),
  });
  const { data: jobContexts = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [visibleTaskCount, setVisibleTaskCount] = useState(apiTasks.length);
  const taskParam = searchParams.get('task');

  // ── Capture pipeline state ──────────────────────────────────────────────────
  const [captureOutbox, setCaptureOutbox] = useState<
    CaptureOutboxItem<TaskCaptureOutboxPayload>[]
  >(() => loadCaptureOutbox<TaskCaptureOutboxPayload>(CAPTURE_OUTBOX_KEY));
  const captureOutboxRef = useRef(captureOutbox);
  const captureProcessing = captureOutbox.some(item => item.status === 'processing');
  const processingPhrase = useProcessingPhrase(captureProcessing);
  const [captureError, setCaptureError] = useState<CaptureErrorState | null>(null);
  // Initialise from localStorage so pending previews survive a page refresh / tab close
  const [captureResults, setCaptureResults] = useState<ProcessCaptureResponse[]>(loadCaptureCache);
  const captureResultsRef = useRef(captureResults);

  function updateCaptureOutbox(items: CaptureOutboxItem<TaskCaptureOutboxPayload>[]) {
    captureOutboxRef.current = items;
    setCaptureOutbox(items);
    saveCaptureOutbox(CAPTURE_OUTBOX_KEY, items);
  }

  function updateCaptureResults(results: ProcessCaptureResponse[]) {
    captureResultsRef.current = results;
    setCaptureResults(results);
    saveCaptureCache(results);
  }

  function removeCaptureResult(index: number) {
    updateCaptureResults(captureResults.filter((_, i) => i !== index));
  }

  function updateCaptureResultAt(index: number, result: ProcessCaptureResponse | null) {
    if (!result || result.previews.length === 0) {
      removeCaptureResult(index);
      return;
    }
    updateCaptureResults(captureResults.map((item, i) => (i === index ? result : item)));
  }

  useEffect(() => {
    if (!taskParam) return;

    const cached = apiTasks.find(task => task.id === taskParam);
    if (cached) {
      setEditingTask(cached);
      return;
    }

    let cancelled = false;
    getTask(taskParam)
      .then(task => {
        if (!cancelled) setEditingTask(task);
      })
      .catch(() => {
        if (!cancelled) {
          const next = new URLSearchParams(searchParams);
          next.delete('task');
          setSearchParams(next, { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiTasks, searchParams, setSearchParams, taskParam]);

  function closeTaskPanel() {
    setEditingTask(null);
    if (taskParam) {
      const next = new URLSearchParams(searchParams);
      next.delete('task');
      setSearchParams(next, { replace: true });
    }
  }

  const runCaptureOutboxItem = async (
    item: CaptureOutboxItem<TaskCaptureOutboxPayload>,
  ) => {
    updateCaptureOutbox(
      captureOutboxRef.current.map(existing =>
        existing.id === item.id ? { ...existing, status: 'processing', error: undefined } : existing,
      ),
    );
    setCaptureError(null);

    try {
      const result = await processCapture(item.payload.raw, item.payload.job_context);
      const completed = result.auto_completed ?? [];
      if (completed.length > 0) {
        completed.forEach(completedItem => {
          toast.success('Saved as done', {
            description: completedItem.completion_signal
              ? `${completedItem.task.title} from "${completedItem.completion_signal}"`
              : completedItem.task.title,
          });
        });
        queryClient.invalidateQueries({ queryKey: ['tasks'] });
      }
      if (result.previews.length > 0) {
        updateCaptureResults([...captureResultsRef.current, result]);
      }
      updateCaptureOutbox(captureOutboxRef.current.filter(existing => existing.id !== item.id));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Capture failed. Try again.';
      const debug = err instanceof ApiError ? err.debug : undefined;
      setCaptureError({ message, debug });
      updateCaptureOutbox(
        captureOutboxRef.current.map(existing =>
          existing.id === item.id ? { ...existing, status: 'failed', error: message } : existing,
        ),
      );
    }
  };

  const handleCapture = async (payload: CapturePayload) => {
    const jobContext = payload.meta.contextHint ?? 'personal';
    const item: CaptureOutboxItem<TaskCaptureOutboxPayload> = {
      id: makeCaptureOutboxId(),
      raw: payload.raw,
      payload: { raw: payload.raw, job_context: jobContext },
      status: 'processing',
      createdAt: new Date().toISOString(),
    };
    updateCaptureOutbox([...captureOutboxRef.current, item]);
    void runCaptureOutboxItem(item);
  };

  return (
    <>
    <PageWrapper
      title="Tasks"
      subtitle={`${visibleTaskCount} visible of ${apiTasks.length} task${apiTasks.length !== 1 ? 's' : ''}`}
      hideSubtitleOnMobile
      headerClassName="py-3.5 md:py-5"
      mainClassName="pt-3 md:pt-5"
      action={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setNewProjectOpen(true)}>+ Project</Button>
          <Button size="sm" onClick={() => setNewTaskOpen(true)}>+ New task</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <CaptureInput onCapture={handleCapture} />

        <CaptureOutboxList
          items={captureOutbox}
          label="Task capture"
          onRetry={item => void runCaptureOutboxItem(item)}
          onDismiss={id => updateCaptureOutbox(captureOutbox.filter(item => item.id !== id))}
        />

        {/* Processing indicator */}
        <AnimatePresence>
          {captureProcessing && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="card-frost flex items-center gap-3 px-5 py-4"
            >
              <div className="flex items-center gap-[5px]">
                {[0, 1, 2].map(i => (
                  <motion.span
                    key={i}
                    className="block w-[6px] h-[6px] rounded-full bg-[#D83A2E]"
                    animate={{ opacity: [0.25, 1, 0.25], scale: [0.75, 1.25, 0.75] }}
                    transition={{
                      duration: 1.1,
                      repeat: Infinity,
                      delay: i * 0.18,
                      ease: 'easeInOut',
                    }}
                  />
                ))}
              </div>
              <AnimatePresence mode="wait">
                <motion.span
                  key={processingPhrase}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="text-sm font-medium text-ink-2 tracking-wide"
                >
                  {processingPhrase}
                </motion.span>
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error */}
        {captureError && (
          <CaptureErrorPanel
            error={captureError}
            onDismiss={() => setCaptureError(null)}
          />
        )}

        {/* Preview */}
        {captureResults.map((captureResult, index) => (
          <CapturePreviewList
            key={`${captureResult.raw}-${index}`}
            previews={captureResult.previews}
            raw={captureResult.raw}
            job_context={captureResult.job_context as JobContext}
            onAllDismissed={() => removeCaptureResult(index)}
            onPreviewDismissed={remaining =>
              updateCaptureResultAt(index, { ...captureResult, previews: remaining })
            }
          />
        ))}

        <div className="flex items-center gap-2 px-1">
          {(['active', 'deferred'] as const).map(mode => {
            const isActive = viewMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
                  (isActive
                    ? 'bg-ink text-white border-ink'
                    : 'text-ink-2 border-ink/15 hover:border-ink/30')
                }
              >
                {mode === 'active' ? 'Active' : 'Deferred'}
              </button>
            );
          })}
        </div>

        {tasksLoading || apiTasks.length === 0 ? (
          <TaskEmptyState loading={tasksLoading} />
        ) : (
          <MissionBoard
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
    <ProjectDrawer open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
    <EditTaskPanel
      task={editingTask}
      onClose={closeTaskPanel}
      onTaskChanged={setEditingTask}
    />
    </>
  );
}

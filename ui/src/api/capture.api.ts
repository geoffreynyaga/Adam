import type { JobContext } from '@/types';

import { post } from './utils';

export interface CaptureTaskPreview {
  title: string;
  context_slug?: JobContext | null;
  job_context?: JobContext;
  priority: 1 | 2 | 3 | 4 | 5;
  deadline?: string | null;
  estimated_minutes: number;
  collaborator_ids: string[];
  project_id: number | null;
  source: string;
  ai_description?: string | null;
  status?: 'active' | 'completed';
  completion_signal?: string;
  is_high_stakes?: boolean;
  stakes_reason?: string;
  subtasks?: { title: string; order?: number }[];
  new_project?: { title: string; description?: string };
}

export interface CaptureWarnings {
  unresolved_handles: string[];
  unresolved_project: string | null;
}

export interface CapturePreviewItem {
  claude_output: Record<string, unknown>;
  task: CaptureTaskPreview;
  warnings: CaptureWarnings;
}

export interface ProcessCaptureResponse {
  previews: CapturePreviewItem[];
  auto_completed?: {
    task: {
      id: number;
      title: string;
      status: string;
      completion_signal?: string;
    };
    completion_signal: string;
    confidence: number;
  }[];
  raw: string;
  job_context: JobContext;
}

export async function processCapture(
  raw: string,
  job_context: JobContext,
): Promise<ProcessCaptureResponse> {
  return post('/api/tasks/capture/process/', { raw, job_context });
}

export interface ConfirmCapturePayload {
  task: CaptureTaskPreview;
  claude_output: Record<string, unknown>;
  raw: string;
  job_context: JobContext;
  outcome?: string;
}

export async function confirmCapture(payload: ConfirmCapturePayload): Promise<unknown> {
  return post('/api/tasks/capture/confirm/', payload);
}

export async function discardCapture(payload: {
  raw: string;
  job_context: JobContext;
  claude_output: Record<string, unknown>;
}): Promise<void> {
  await post('/api/tasks/capture/discard/', payload);
}

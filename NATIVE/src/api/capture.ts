import { post } from './utils';

const TASK_CAPTURE_PROCESS_PATH = '/api/tasks/capture/process/';

export interface VoiceCapturePayload {
  raw: string;
  transcript: string;
  source: 'voice';
  is_voice: true;
  job_context?: string;
  job_context_options?: string[];
}

export interface VoiceCaptureResult {
  previews: unknown[];
  auto_completed: unknown[];
  auto_saved: unknown[];
  raw: string;
  job_context: string;
  spoken_response?: string;
}

export async function processVoiceCapture(payload: VoiceCapturePayload): Promise<VoiceCaptureResult> {
  return post<VoiceCaptureResult>(TASK_CAPTURE_PROCESS_PATH, payload);
}

export interface TextCaptureResult {
  previews: unknown[];
  auto_completed?: unknown[];
  auto_saved?: unknown[];
  raw: string;
  job_context: string;
}

/**
 * Text capture from the mobile capture bar. Mirrors the web
 * processCapture(raw, job_context) call against the same endpoint.
 */
export async function processTextCapture(
  raw: string,
  jobContext: string | null,
): Promise<TextCaptureResult> {
  return post<TextCaptureResult>(TASK_CAPTURE_PROCESS_PATH, {
    raw,
    job_context: jobContext ?? 'personal',
  });
}

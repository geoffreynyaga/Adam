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

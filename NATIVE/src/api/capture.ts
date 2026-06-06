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

export async function processVoiceCapture(payload: VoiceCapturePayload): Promise<unknown> {
  return post(TASK_CAPTURE_PROCESS_PATH, payload);
}

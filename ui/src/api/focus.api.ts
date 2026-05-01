import { get, patch, post } from './utils';

import type { DistractionType } from '@/types';

export interface RemainingMinutesResponse {
  remaining_minutes: number;
  prior_elapsed_seconds: number;
  prior_session_count: number;
}

export interface ApiSession {
  id: number;
  kind: string;
  task: number | null;
  planned_minutes: number;
  started_at: string;
  ended_at: string | null;
  status: string;
  elapsed_seconds: number;
  notes: string;
  source: string;
  distractions: { id: number; type: string; at_seconds: number; note: string }[];
}

export interface CreateSessionPayload {
  kind: 'task' | 'meeting' | 'free';
  task?: number;
  planned_minutes: number;
  source: string;
}

export interface EndSessionPayload {
  status: 'completed' | 'ended_early';
  elapsed_seconds: number;
  notes?: string;
}

export interface CreateDistractionPayload {
  type: DistractionType;
  at_seconds: number;
  note?: string;
}

export function fetchRemaining(taskId: number): Promise<RemainingMinutesResponse> {
  return get(`/api/focus/sessions/remaining/?task=${taskId}`);
}

export function createSession(payload: CreateSessionPayload): Promise<ApiSession> {
  return post('/api/focus/sessions/', payload);
}

export function endSession(sessionId: number, payload: EndSessionPayload): Promise<ApiSession> {
  return post(`/api/focus/sessions/${sessionId}/end/`, payload);
}

export function createDistraction(
  sessionId: number,
  payload: CreateDistractionPayload,
): Promise<{ id: number; type: string; at_seconds: number }> {
  return post(`/api/focus/sessions/${sessionId}/distractions/`, payload);
}

export function patchSessionNotes(
  sessionId: number,
  notes: string,
): Promise<{ notes: string }> {
  return patch(`/api/focus/sessions/${sessionId}/notes/`, { notes });
}

export interface ParseAction {
  type: 'distraction' | 'mood' | 'notes';
  id?: number;
  kind?: string;
  labels?: string[];
  appended?: string;
}

export function parseSessionText(
  sessionId: number,
  text: string,
  elapsed_seconds: number,
): Promise<{ actions: ParseAction[] }> {
  return post(`/api/focus/sessions/${sessionId}/parse-text/`, { text, elapsed_seconds });
}

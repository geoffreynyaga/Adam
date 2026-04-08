import { get, patch, post } from './utils';

export interface CalendarFeed {
  id: number;
  name: string;
  slug: string;
  source_type: string;
  default_job_context: { id: number; name: string; slug: string; color_hex: string } | null;
  color: string;
  timezone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ImportBatch {
  id: number;
  feed: number;
  uploaded_file_name: string;
  uploaded_file_size_bytes: number;
  status: 'running' | 'success' | 'partial' | 'failed';
  events_seen_count: number;
  events_created_count: number;
  events_updated_count: number;
  events_unchanged_count: number;
  events_missing_count: number;
  error_text: string;
  started_at: string;
  finished_at: string | null;
}

export interface CalendarEvent {
  id: number;
  feed: number;
  title: string;
  description?: string;
  location?: string;
  starts_at: string;
  ends_at: string;
  starts_on_date: string;
  is_all_day: boolean;
  is_recurring: boolean;
  status: string;
  busy_status?: string;
  organizer_email?: string;
  attendee_count?: number;
  attendees_json?: Array<{ email: string; cn: string; role: string; status: string }>;
  meeting_url?: string;
  job_context: { id: number; name: string; slug: string; color_hex: string } | null;
  context_source?: string;
  is_cancelled: boolean;
  is_missing_from_latest_import: boolean;
  linked_task_id: number | null;
  linked_task?: { id: number; title: string } | null;
  created_at?: string;
  updated_at?: string;
}

export interface EventListParams {
  start?: string;
  end?: string;
  feed?: number;
  include_cancelled?: boolean;
}

export async function getFeeds(): Promise<CalendarFeed[]> {
  return get('/api/calendar/feeds/');
}

export async function createFeed(payload: { name: string; default_job_context_slug?: string; timezone?: string }): Promise<CalendarFeed> {
  return post('/api/calendar/feeds/create/', payload);
}

export async function updateFeed(id: number, payload: Partial<CalendarFeed>): Promise<CalendarFeed> {
  return patch(`/api/calendar/feeds/${id}/`, payload);
}

export async function getEvents(params: EventListParams = {}): Promise<CalendarEvent[]> {
  const query = new URLSearchParams();
  if (params.start) query.set('start', params.start);
  if (params.end) query.set('end', params.end);
  if (params.feed) query.set('feed', String(params.feed));
  if (params.include_cancelled) query.set('include_cancelled', 'true');
  const qs = query.toString();
  return get(`/api/calendar/events/${qs ? '?' + qs : ''}`);
}

export async function getEventDetail(id: number): Promise<CalendarEvent> {
  return get(`/api/calendar/events/${id}/`);
}

export async function patchEvent(id: number, payload: { linked_task_id?: number | null; job_context_slug?: string | null }): Promise<CalendarEvent> {
  return patch(`/api/calendar/events/${id}/`, payload);
}

export async function importIcs(feedId: number, file: File): Promise<ImportBatch> {
  const form = new FormData();
  form.append('file', file);

  const match = document.cookie.match(/csrftoken=([^;]+)/);
  const csrf = match ? match[1] : '';

  const resp = await fetch(`/api/calendar/feeds/${feedId}/import/`, {
    method: 'POST',
    headers: { 'X-CSRFToken': csrf },
    credentials: 'include',
    body: form,
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Import failed (${resp.status}): ${text}`);
  }
  return resp.json();
}

export async function getBatches(feedId: number): Promise<ImportBatch[]> {
  return get(`/api/calendar/feeds/${feedId}/batches/`);
}

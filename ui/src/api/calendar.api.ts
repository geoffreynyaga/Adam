import { get } from './utils';

export interface Meeting {
  id: number;
  device_event_id: string;
  device_calendar_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  starts_on_date: string;
  location: string;
  organizer_email: string;
  attendees_json: { email?: string; name?: string; status?: string }[];
  meeting_url: string;
  recurrence_series_id: string;
  job_context: { id: number; name: string; slug: string; color_hex: string } | null;
  project: { id: number; title: string; slug: string } | null;
  linked_task_id: number | null;
  is_one_on_one: boolean;
  is_cancelled: boolean;
  notes_saved_at: string | null;
  notes_file_path: string;
  source_event_id?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface MeetingListParams {
  start?: string;
  end?: string;
  include_cancelled?: boolean;
}

export async function getMeetings(params: MeetingListParams = {}): Promise<Meeting[]> {
  const query = new URLSearchParams();
  if (params.start) query.set('start', params.start);
  if (params.end) query.set('end', params.end);
  if (params.include_cancelled) query.set('include_cancelled', 'true');
  const qs = query.toString();
  return get(`/api/calendar/meetings/${qs ? '?' + qs : ''}`);
}

export async function getMeetingDetail(id: number): Promise<Meeting> {
  return get(`/api/calendar/meetings/${id}/`);
}

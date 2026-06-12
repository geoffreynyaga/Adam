import { get, patch, post } from './utils';

export interface SyncMeetingPayload {
  device_event_id: string;
  device_calendar_id: string;
  device_calendar_title?: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location?: string;
  organizer_email?: string;
  attendees_json?: { email?: string; name?: string; status?: string }[];
  meeting_url?: string;
  recurrence_series_id?: string;
  is_cancelled?: boolean;
}

export interface MeetingRecord {
  id: number;
  device_event_id: string;
  confirmed_meeting_id: number | null;
  notes_saved_at: string | null;
  notes_file_path: string;
  suggested_is_recurring: boolean;
  is_done: boolean;
}

export interface ConfirmedMeetingRecord {
  id: number;
  device_event_id: string;
  device_calendar_id: string;
  device_calendar_title: string;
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
  is_recurring: boolean;
  is_done: boolean;
  is_cancelled: boolean;
  notes_saved_at: string | null;
  notes_file_path: string;
  counterparties: {
    id: string;
    full_name: string;
    handle: string | null;
    email: string;
    matched_email: string;
    is_fuzzy: boolean;
  }[];
  source_event_id: number | null;
}

export interface SavedContact {
  id: string;
  full_name: string;
  handle: string | null;
  email: string;
  already_exists?: boolean;
}

export interface SaveContactPayload {
  full_name: string;
  email: string;
  context_slug?: string;
}

export interface SaveMeetingNotesPayload {
  notes_markdown: string;
  job_context_slug: string;
  project_id?: number | null;
  is_one_on_one?: boolean;
  is_recurring?: boolean;
  notes_file_path?: string;
}

export interface MeetingSuggestion {
  id: number;
  meeting: number;
  meeting_title: string;
  meeting_date: string;
  title: string;
  description: string;
  source_excerpt: string;
  status: 'pending' | 'approved' | 'dismissed';
  approved_at: string | null;
  dismissed_at: string | null;
  resulting_task_id: number | null;
  created_at: string;
}

export const SyncMeetingsAPI = (meetings: SyncMeetingPayload[]) =>
  post<MeetingRecord[]>('/api/calendar/staged-events/sync/', { meetings });

export const SaveMeetingNotesAPI = (id: number, payload: SaveMeetingNotesPayload) =>
  post<ConfirmedMeetingRecord>(`/api/calendar/staged-events/${id}/notes/`, payload);

export const GetMeetingSuggestionsAPI = (meetingId: number) =>
  get<MeetingSuggestion[]>(`/api/calendar/meetings/suggestions/?meeting=${meetingId}`);

export const ApproveSuggestionAPI = (pk: number) =>
  post<MeetingSuggestion>(`/api/calendar/meetings/suggestions/${pk}/approve/`, {});

export const DismissSuggestionAPI = (pk: number) =>
  post<MeetingSuggestion>(`/api/calendar/meetings/suggestions/${pk}/dismiss/`, {});

export const SaveContactAPI = (payload: SaveContactPayload) =>
  post<SavedContact>('/api/people/contacts/', payload);

export const UpdateContactEmailAPI = (contactId: string, email: string) =>
  patch<SavedContact>(`/api/people/contacts/${contactId}/`, { email });

export const GetAllPendingSuggestionsAPI = () =>
  get<MeetingSuggestion[]>('/api/calendar/meetings/suggestions/?status=pending');

export const SearchMeetingsAPI = (search: string) =>
  get<ConfirmedMeetingRecord[]>(`/api/calendar/meetings/?search=${encodeURIComponent(search)}`);

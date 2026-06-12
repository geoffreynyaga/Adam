import { get, patch, post } from './utils';

export interface Meeting {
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
    aliases: string;
    matched_email: string;
    is_fuzzy: boolean;
  }[];
  focus_session: { id: number; status: string } | null;
  source_event_id?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface StagedCalendarEvent {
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
  is_cancelled: boolean;
  is_confirmed: boolean;
  confirmed_meeting_id: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface CalendarRangeParams {
  start?: string;
  end?: string;
  include_cancelled?: boolean;
  device_calendar_id?: string;
}

export type MeetingListParams = CalendarRangeParams;

function buildRangeQuery(params: CalendarRangeParams): string {
  const query = new URLSearchParams();
  if (params.start) query.set('start', params.start);
  if (params.end) query.set('end', params.end);
  if (params.include_cancelled) query.set('include_cancelled', 'true');
  if (params.device_calendar_id) query.set('device_calendar_id', params.device_calendar_id);
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

export async function getMeetings(params: MeetingListParams = {}): Promise<Meeting[]> {
  return get(`/api/calendar/meetings/${buildRangeQuery(params)}`);
}

export async function getMeetingDetail(id: number): Promise<Meeting> {
  return get(`/api/calendar/meetings/${id}/`);
}

export async function getStagedEvents(
  params: CalendarRangeParams = {},
): Promise<StagedCalendarEvent[]> {
  return get(`/api/calendar/staged-events/${buildRangeQuery(params)}`);
}

export interface SaveNotesPayload {
  notes_markdown: string;
  job_context_slug: string;
  project_id?: number | null;
  is_one_on_one?: boolean;
  is_recurring?: boolean;
}

export interface AddMeetingNotesPayload {
  notes_markdown: string;
  notes_file_path?: string;
}

export async function saveStagedEventNotes(
  id: number,
  payload: SaveNotesPayload,
): Promise<Meeting> {
  return post(`/api/calendar/staged-events/${id}/notes/`, payload);
}

export async function patchStagedEventAttendees(
  id: number,
  attendees: StagedCalendarEvent['attendees_json'],
): Promise<StagedCalendarEvent> {
  return patch(`/api/calendar/staged-events/${id}/attendees/`, { attendees_json: attendees });
}

export interface CalendarSettings {
  default_job_context_id: number | null;
  default_job_context_slug: string | null;
  default_job_context_name: string | null;
  default_device_calendar_id: string | null;
  available_calendars: { id: string; title: string }[];
}

export async function getCalendarSettings(): Promise<CalendarSettings> {
  return get('/api/calendar/settings/');
}

export async function updateCalendarSettings(payload: {
  default_job_context?: number | null;
  default_device_calendar_id?: string;
}): Promise<CalendarSettings> {
  return patch('/api/calendar/settings/', payload);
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

export async function patchMeetingAttendees(
  id: number,
  attendees: Meeting['attendees_json'],
): Promise<Meeting> {
  return patch(`/api/calendar/meetings/${id}/attendees/`, { attendees_json: attendees });
}

export async function addMeetingNotes(
  id: number,
  payload: AddMeetingNotesPayload,
): Promise<Meeting> {
  return post(`/api/calendar/meetings/${id}/notes/`, payload);
}

export interface MeetingSettingsPayload {
  job_context_slug?: string | null;
  is_one_on_one?: boolean;
  is_recurring?: boolean;
  is_done?: boolean;
}

export async function updateMeetingSettings(
  id: number,
  payload: MeetingSettingsPayload,
): Promise<Meeting> {
  return patch(`/api/calendar/meetings/${id}/settings/`, payload);
}

export async function renameMeetingNotesFile(id: number, filename: string): Promise<Meeting> {
  return post(`/api/calendar/meetings/${id}/rename-notes/`, { filename });
}

export async function searchNoteFiles(query: string): Promise<string[]> {
  const response = await get(`/api/notes/search/?q=${encodeURIComponent(query)}`);
  return response.matches ?? [];
}

export async function getMeetingSuggestions(
  params: { status?: string; meeting?: number } = {},
): Promise<MeetingSuggestion[]> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.meeting != null) query.set('meeting', String(params.meeting));
  const qs = query.toString();
  return get(`/api/calendar/meetings/suggestions/${qs ? '?' + qs : ''}`);
}

export async function approveMeetingSuggestion(id: number): Promise<MeetingSuggestion> {
  return post(`/api/calendar/meetings/suggestions/${id}/approve/`, {});
}

export async function dismissMeetingSuggestion(id: number): Promise<MeetingSuggestion> {
  return post(`/api/calendar/meetings/suggestions/${id}/dismiss/`, {});
}

// ─── Meeting accept / unattended ──────────────────────────────────────────────

export interface AcceptMeetingResponse extends Meeting {
  focus_session_id: number;
  meeting_ended: boolean;
}

export async function acceptMeeting(id: number): Promise<AcceptMeetingResponse> {
  return post(`/api/calendar/meetings/${id}/accept/`, {});
}

export async function acceptStagedEvent(id: number): Promise<AcceptMeetingResponse> {
  return post(`/api/calendar/staged-events/${id}/accept/`, {});
}

export interface UnattendedMeetingResponse extends Meeting {
  focus_session_id: number;
  focus_session_status: string;
}

export async function markMeetingUnattended(id: number): Promise<UnattendedMeetingResponse> {
  return patch(`/api/calendar/meetings/${id}/unattended/`, {});
}

// ─── People / contacts ────────────────────────────────────────────────────────

export interface ContactSavePayload {
  full_name: string;
  email: string;
  context_slug?: string;
}

export interface SavedContact {
  id: string;
  full_name: string;
  handle: string | null;
  email: string;
  already_exists?: boolean;
}

export async function saveContact(payload: ContactSavePayload): Promise<SavedContact> {
  return post('/api/people/contacts/', payload);
}

export async function updateContactEmail(contactId: string, email: string): Promise<SavedContact> {
  return patch(`/api/people/contacts/${contactId}/`, { email });
}

export async function addContactAlias(
  contactId: string,
  currentAliases: string,
  newName: string,
): Promise<SavedContact> {
  const trimmed = currentAliases.trim();
  const aliases = trimmed ? `${trimmed}, ${newName}` : newName;
  return patch(`/api/people/contacts/${contactId}/`, { aliases });
}

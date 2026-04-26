/**
 * Shared calendar screen data shapes used across the native calendar feature.
 */
export type DeviceCalendarSummary = {
  id: string;
  title: string;
  color: string;
  source: string;
};

export type DeviceEvent = {
  id: string;
  calendarId: string;
  stagedEventId?: number;
  backendMeetingId?: number;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  type: 'meeting' | 'personal' | 'deadline' | 'reminder' | 'block';
  color: string;
  location?: string;
  note?: string;
  attendeeNames: string[];
  attendeesJson: { email?: string; name?: string; status?: string }[];
  organizerEmail?: string;
  meetingUrl?: string;
  recurrenceSeriesId?: string;
  notesSavedAt?: string;
  notesFilePath?: string;
};

export type JobContext = {
  id: number;
  name: string;
  slug: string;
  colorHex: string;
};

export type ProjectOption = {
  id: number;
  title: string;
  slug: string;
  contextSlug: string | null;
};

export type CalendarView = 'agenda' | 'day' | 'week';

import { Ionicons } from '@expo/vector-icons';
import { GetJobContextsAPI } from '@/api/contexts';
import { GetProjectsAPI } from '@/api/tasks';
import { SaveMeetingNotesAPI, SyncMeetingsAPI } from '@/api/calendar';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import * as Calendar from 'expo-calendar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getFromSecureStore, saveToSecureStore } from '@/api/utils';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SegmentedControl } from '@/components/ui/SegmentedControl';

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type DeviceCalendarSummary = {
  id: string;
  title: string;
  color: string;
  source: string;
};

type DeviceEvent = {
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

type JobContext = {
  id: number;
  name: string;
  slug: string;
  colorHex: string;
};

type ProjectOption = {
  id: number;
  title: string;
  slug: string;
  contextSlug: string | null;
};

const DEFAULT_PERMISSION_MESSAGE =
  'ADAM needs calendar access before it can show your agenda.';

function getDates(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dates: Date[] = [];
  for (let i = 0; i < firstDay; i++) dates.push(new Date(0));
  for (let d = 1; d <= daysInMonth; d++) dates.push(new Date(year, month, d));
  return dates;
}

function dateStr(d: Date) {
  if (!d.getFullYear()) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function eventTypeFor(event: Calendar.Event, attendeeCount: number): DeviceEvent['type'] {
  if (event.allDay) return 'deadline';
  if (attendeeCount > 0) return 'meeting';
  const text = `${event.title ?? ''} ${event.location ?? ''} ${event.notes ?? ''}`.toLowerCase();
  if (text.includes('meet.google.com') || text.includes('zoom') || text.includes('teams')) {
    return 'meeting';
  }
  return 'personal';
}

function calendarColor(raw: string | undefined | null) {
  if (!raw) return Colors.accent;
  if (raw.startsWith('#')) return raw;
  return `#${raw}`;
}

function extractMeetingUrl(event: Calendar.Event) {
  if (event.url) return event.url;
  const text = `${event.notes ?? ''}`;
  const match = text.match(/https:\/\/[^\s]+/);
  return match?.[0] ?? '';
}

function extractOrganizerEmail(event: Calendar.Event) {
  if (event.organizer?.url?.startsWith('mailto:')) {
    return event.organizer.url.replace('mailto:', '');
  }
  return event.organizerEmail ?? '';
}

function EventCard({ event }: { event: DeviceEvent }) {
  const isDeadline = event.type === 'deadline';
  return (
    <View style={styles.eventCard}>
      <View style={styles.eventBody}>
        <View style={styles.eventHeaderRow}>
          <View style={styles.eventTitleRow}>
            <View style={[styles.eventAccentDot, { backgroundColor: event.color }]} />
            <Text style={styles.eventTitle}>{event.title}</Text>
          </View>
          <View style={[styles.eventTypeBadge, { backgroundColor: `${event.color}18` }]}>
            <Text style={[styles.eventTypeText, { color: event.color }]}>
              {event.type.replace('_', ' ')}
            </Text>
          </View>
        </View>
        <Text style={styles.eventTime}>
          {isDeadline ? `Due ${event.startTime}` : `${event.startTime} - ${event.endTime}`}
        </Text>
        {event.location ? <Text style={styles.eventLocation}>{event.location}</Text> : null}
        {event.note ? <Text style={styles.eventNote}>{event.note}</Text> : null}
      </View>
    </View>
  );
}

function TimelineSlot({ hour, events }: { hour: number; events: DeviceEvent[] }) {
  const label = hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
  return (
    <View style={styles.timeSlot}>
      <Text style={styles.timeLabel}>{label}</Text>
      <View style={styles.timeSlotContent}>
        <View style={styles.timeSlotLine} />
        {events.map((ev) => (
          <View key={ev.id} style={[styles.timeBlock, { backgroundColor: `${ev.color}20` }]}>
            <Text style={[styles.timeBlockTitle, { color: ev.color }]}>{ev.title}</Text>
            <Text style={[styles.timeBlockTime, { color: ev.color }]}>
              {ev.startTime} - {ev.endTime}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function CalendarScreen() {
  const today = useMemo(() => new Date(), []);
  const [view, setView] = useState('agenda');
  const [selectedDate, setSelectedDate] = useState(dateStr(today));
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [detailEvent, setDetailEvent] = useState<DeviceEvent | null>(null);
  const [notesEvent, setNotesEvent] = useState<DeviceEvent | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<string>('undetermined');
  const [permissionMessage, setPermissionMessage] = useState(DEFAULT_PERMISSION_MESSAGE);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isSavingPicker, setIsSavingPicker] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [availableCalendars, setAvailableCalendars] = useState<DeviceCalendarSummary[]>([]);
  const [selectedCalendarIds, setSelectedCalendarIds] = useState<string[]>([]);
  const [draftCalendarIds, setDraftCalendarIds] = useState<string[]>([]);
  const [events, setEvents] = useState<DeviceEvent[]>([]);
  const [jobContexts, setJobContexts] = useState<JobContext[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [notesMarkdown, setNotesMarkdown] = useState('');
  const [selectedContextSlug, setSelectedContextSlug] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [notesOneOnOne, setNotesOneOnOne] = useState(false);
  const [notesError, setNotesError] = useState('');

  const loadEventsForSelection = async (
    calendarIds: string[],
    year: number,
    month: number,
    calendars = availableCalendars
  ) => {
    if (!calendarIds.length) {
      setEvents([]);
      return;
    }

    const rangeStart = new Date(year, month, 1, 0, 0, 0, 0);
    const rangeEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);

    const rawEvents = await Calendar.getEventsAsync(calendarIds, rangeStart, rangeEnd);
    const normalizedEvents = await Promise.all(
      rawEvents.map(async (event) => {
        let attendees: Calendar.Attendee[] = [];

        try {
          attendees = await Calendar.getAttendeesForEventAsync(event.id);
        } catch {
          attendees = [];
        }

        const startDate = event.startDate instanceof Date ? event.startDate : new Date(event.startDate);
        const endDate = event.endDate instanceof Date ? event.endDate : new Date(event.endDate);
        const matchedCalendar = calendars.find((calendar) => calendar.id === event.calendarId);
        const attendeesJson = attendees.map((attendee) => ({
          email: attendee.email ?? undefined,
          name: attendee.name || undefined,
          status: attendee.status ? String(attendee.status) : undefined,
        }));
        const attendeeNames = attendeesJson.map((attendee) => attendee.name || attendee.email || 'Unknown attendee');

        return {
          id: event.id,
          calendarId: event.calendarId,
          title: event.title || '(untitled event)',
          date: dateStr(startDate),
          startTime: formatTime(startDate),
          endTime: formatTime(endDate),
          startsAt: startDate.toISOString(),
          endsAt: endDate.toISOString(),
          type: eventTypeFor(event, attendeeNames.length),
          color: matchedCalendar?.color || Colors.accent,
          location: event.location || undefined,
          note: event.notes || undefined,
          attendeeNames,
          attendeesJson,
          organizerEmail: extractOrganizerEmail(event) || undefined,
          meetingUrl: extractMeetingUrl(event) || undefined,
          recurrenceSeriesId: '',
        } satisfies DeviceEvent;
      })
    );

    normalizedEvents.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.startTime.localeCompare(b.startTime);
    });

    try {
      const syncedMeetings = await SyncMeetingsAPI(
        normalizedEvents.map((event) => ({
          device_event_id: event.id,
          device_calendar_id: event.calendarId,
          title: event.title,
          starts_at: event.startsAt,
          ends_at: event.endsAt,
          location: event.location,
          organizer_email: event.organizerEmail,
          attendees_json: event.attendeesJson,
          meeting_url: event.meetingUrl,
          recurrence_series_id: event.recurrenceSeriesId,
          is_cancelled: false,
        }))
      );
      const byDeviceId = new Map(syncedMeetings.map((meeting) => [meeting.device_event_id, meeting]));
      setEvents(
        normalizedEvents.map((event) => {
          const synced = byDeviceId.get(event.id);
          if (!synced) return event;
          return {
            ...event,
            stagedEventId: synced.id,
            backendMeetingId: synced.confirmed_meeting_id ?? undefined,
            notesSavedAt: synced.notes_saved_at ?? undefined,
            notesFilePath: synced.notes_file_path || undefined,
          };
        })
      );
    } catch (error) {
      console.log('Calendar meeting sync failed', error);
      setEvents(normalizedEvents);
    }
  };

  const bootstrapCalendarState = async (requestPermission = false) => {
    setIsRefreshing(true);
    try {
      const permission = requestPermission
        ? await Calendar.requestCalendarPermissionsAsync()
        : await Calendar.getCalendarPermissionsAsync();
      setPermissionStatus(permission.status);

      if (!permission.granted) {
        setAvailableCalendars([]);
        setSelectedCalendarIds([]);
        setDraftCalendarIds([]);
        setEvents([]);
        setPermissionMessage(
          permission.status === 'denied'
            ? 'Calendar access is off. Turn it back on to load your agenda.'
            : DEFAULT_PERMISSION_MESSAGE
        );
        return;
      }

      const deviceCalendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const normalizedCalendars = deviceCalendars
        .map((calendar) => ({
          id: calendar.id,
          title: calendar.title,
          color: calendarColor(calendar.color),
          source: calendar.source?.name || 'Device calendar',
        }))
        .sort((a, b) => a.title.localeCompare(b.title));

      setAvailableCalendars(normalizedCalendars);

      const storedIdsRaw = await getFromSecureStore('calendarIds');
      const storedIds = storedIdsRaw ? (JSON.parse(storedIdsRaw) as string[]) : [];
      const validIds = storedIds.filter((id) => normalizedCalendars.some((calendar) => calendar.id === id));

      setSelectedCalendarIds(validIds);
      setDraftCalendarIds(validIds);

      if (!validIds.length) {
        setEvents([]);
        setIsPickerOpen(true);
        setPermissionMessage('Pick which calendars ADAM should read.');
        return;
      }

      setPermissionMessage(`Showing ${validIds.length} selected calendar${validIds.length === 1 ? '' : 's'}.`);
      await loadEventsForSelection(validIds, calYear, calMonth, normalizedCalendars);
    } catch (error) {
      setEvents([]);
      setPermissionMessage('Calendar sync failed. Try again.');
      console.log('Calendar bootstrap failed', error);
    } finally {
      setIsRefreshing(false);
      setIsBootstrapping(false);
    }
  };

  useEffect(() => {
    bootstrapCalendarState(false);
  }, []);

  useEffect(() => {
    Promise.all([GetJobContextsAPI(), GetProjectsAPI()])
      .then(([contexts, apiProjects]) => {
        setJobContexts(contexts);
        setProjects(
          apiProjects.map((project) => ({
            id: project.id,
            title: project.title,
            slug: project.slug,
            contextSlug: project.context?.slug ?? null,
          }))
        );
      })
      .catch((error) => {
        console.log('Calendar supporting data failed', error);
      });
  }, []);

  useEffect(() => {
    if (!selectedCalendarIds.length || permissionStatus !== 'granted') return;
    loadEventsForSelection(selectedCalendarIds, calYear, calMonth).catch((error) => {
      console.log('Calendar month refresh failed', error);
    });
  }, [selectedCalendarIds, calYear, calMonth, permissionStatus, availableCalendars]);

  const selectedEvents = useMemo(
    () => events.filter((event) => event.date === selectedDate),
    [events, selectedDate]
  );

  const dates = getDates(calYear, calMonth);

  const eventsByDate = useMemo(
    () =>
      events.reduce<Record<string, DeviceEvent[]>>((acc, event) => {
        if (!acc[event.date]) acc[event.date] = [];
        acc[event.date].push(event);
        return acc;
      }, {}),
    [events]
  );

  const agendaDates = useMemo(
    () => [...new Set(events.map((event) => event.date))].sort(),
    [events]
  );

  const selDateObj = new Date(`${selectedDate}T00:00:00`);
  const dayOfWeek = selDateObj.getDay();
  const weekStart = new Date(selDateObj);
  weekStart.setDate(selDateObj.getDate() - dayOfWeek);
  const weekDates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    weekDates.push(dateStr(d));
  }

  const timelineHours = Array.from({ length: 13 }, (_, i) => i + 8);

  const todayLabel = dateStr(new Date());
  const hasSelection = selectedCalendarIds.length > 0;

  const requestPermission = async () => {
    await bootstrapCalendarState(true);
  };

  const openNotesSheet = (event: DeviceEvent) => {
    setNotesEvent(event);
    setSelectedContextSlug(
      jobContexts.length === 1 ? jobContexts[0].slug : selectedContextSlug
    );
    setSelectedProjectId(null);
    setNotesOneOnOne(event.attendeeNames.length === 1);
    setNotesMarkdown('');
    setNotesError('');
    setDetailEvent(null);
    setIsNotesOpen(true);
  };

  const toggleDraftCalendar = (calendarId: string) => {
    setDraftCalendarIds((current) =>
      current.includes(calendarId)
        ? current.filter((id) => id !== calendarId)
        : [...current, calendarId]
    );
  };

  const saveCalendarSelection = async () => {
    if (!draftCalendarIds.length) return;

    setIsSavingPicker(true);
    try {
      await saveToSecureStore('calendarIds', JSON.stringify(draftCalendarIds));
      await saveToSecureStore('calendarPicked', 'true');
      setSelectedCalendarIds(draftCalendarIds);
      setPermissionMessage(
        `Showing ${draftCalendarIds.length} selected calendar${draftCalendarIds.length === 1 ? '' : 's'}.`
      );
      setIsPickerOpen(false);
      await loadEventsForSelection(draftCalendarIds, calYear, calMonth);
    } finally {
      setIsSavingPicker(false);
    }
  };

  const visibleProjects = projects.filter(
    (project) => !selectedContextSlug || !project.contextSlug || project.contextSlug === selectedContextSlug
  );

  const saveMeetingNotes = async () => {
    if (!notesEvent?.stagedEventId) {
      setNotesError('This event has not synced to the backend yet. Pull to refresh and try again.');
      return;
    }
    if (!selectedContextSlug) {
      setNotesError('Choose a context before saving notes.');
      return;
    }
    if (!notesMarkdown.trim()) {
      setNotesError('Paste the meeting notes first.');
      return;
    }

    setIsSavingNotes(true);
    setNotesError('');
    try {
      const saved = await SaveMeetingNotesAPI(notesEvent.stagedEventId, {
        notes_markdown: notesMarkdown,
        job_context_slug: selectedContextSlug,
        project_id: selectedProjectId,
        is_one_on_one: notesOneOnOne,
      });

      setEvents((current) =>
        current.map((event) =>
          event.id === notesEvent.id
            ? {
                ...event,
                stagedEventId: notesEvent.stagedEventId,
                backendMeetingId: saved.id,
                notesSavedAt: saved.notes_saved_at ?? undefined,
                notesFilePath: saved.notes_file_path || undefined,
              }
            : event
        )
      );
      setNotesEvent((current) =>
        current
          ? {
              ...current,
              stagedEventId: notesEvent.stagedEventId,
              backendMeetingId: saved.id,
              notesSavedAt: saved.notes_saved_at ?? undefined,
              notesFilePath: saved.notes_file_path || undefined,
            }
          : current
      );
      setIsNotesOpen(false);
      setNotesEvent(null);
      setNotesMarkdown('');
    } catch (error) {
      setNotesError(error instanceof Error ? error.message : 'Could not save notes.');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const renderAgendaContent = () => {
    if (isBootstrapping) {
      return (
        <View style={styles.emptyStateCard}>
          <ActivityIndicator color={Colors.accent} size="small" />
          <Text style={styles.emptyStateTitle}>Loading your calendar</Text>
          <Text style={styles.emptyStateText}>Checking permissions, calendars, and saved selection.</Text>
        </View>
      );
    }

    if (permissionStatus !== 'granted') {
      return (
        <View style={styles.emptyStateCard}>
          <Text style={styles.emptyStateTitle}>Calendar permission required</Text>
          <Text style={styles.emptyStateText}>{permissionMessage}</Text>
          <Button
            label="Allow calendar access"
            onPress={requestPermission}
            fullWidth
            style={styles.emptyStateButton}
          />
        </View>
      );
    }

    if (!hasSelection) {
      return (
        <View style={styles.emptyStateCard}>
          <Text style={styles.emptyStateTitle}>Pick your calendars</Text>
          <Text style={styles.emptyStateText}>
            Choose which device calendars ADAM should read. You can adjust this later.
          </Text>
          <Button
            label="Choose calendars"
            onPress={() => setIsPickerOpen(true)}
            fullWidth
            style={styles.emptyStateButton}
          />
        </View>
      );
    }

    if (!events.length) {
      return (
        <View style={styles.emptyStateCard}>
          <Text style={styles.emptyStateTitle}>No events in this month</Text>
          <Text style={styles.emptyStateText}>
            Your selected calendars are connected, but there are no events in the visible month.
          </Text>
        </View>
      );
    }

    return null;
  };

  const blockingEmptyState = renderAgendaContent();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.container}>
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View>
              <Text style={styles.screenTitle}>Calendar</Text>
              <Text style={styles.screenSub}>
                {MONTH_LABELS[calMonth]} {calYear}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.calendarButton}
              onPress={() => {
                setDraftCalendarIds(selectedCalendarIds);
                setIsPickerOpen(true);
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="calendar-outline" color={Colors.accent} size={18} />
              <Text style={styles.calendarButtonText}>Calendars</Text>
            </TouchableOpacity>
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance delay={60}>
          <SegmentedControl
            segments={[
              { key: 'agenda', label: 'Agenda' },
              { key: 'day', label: 'Day' },
              { key: 'week', label: 'Week' },
            ]}
            selectedKey={view}
            onChange={setView}
            style={styles.viewToggle}
          />
        </AnimatedEntrance>

        {(view === 'agenda' || view === 'week') && (
          <AnimatedEntrance delay={100}>
            <View style={styles.miniCalendar}>
              <View style={styles.calNav}>
                <TouchableOpacity
                  onPress={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((year) => year - 1);
                    } else {
                      setCalMonth((month) => month - 1);
                    }
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="chevron-back" color={Colors.textSecondary} size={18} />
                </TouchableOpacity>
                <Text style={styles.calNavLabel}>
                  {MONTH_LABELS[calMonth]} {calYear}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((year) => year + 1);
                    } else {
                      setCalMonth((month) => month + 1);
                    }
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="chevron-forward" color={Colors.textSecondary} size={18} />
                </TouchableOpacity>
              </View>

              <View style={styles.calGrid}>
                {DAYS_SHORT.map((day) => (
                  <Text key={day} style={styles.calDayLabel}>{day}</Text>
                ))}
                {dates.map((date, index) => {
                  const ds = dateStr(date);
                  const isSelected = ds === selectedDate;
                  const hasEventsOnDate = ds && eventsByDate[ds]?.length > 0;
                  const isEmpty = !date.getFullYear();
                  return (
                    <TouchableOpacity
                      key={index}
                      style={[styles.calCell, isSelected && styles.calCellSelected]}
                      onPress={() => !isEmpty && setSelectedDate(ds)}
                      disabled={isEmpty}
                      activeOpacity={0.7}
                    >
                      {!isEmpty ? (
                        <>
                          <Text
                            style={[
                              styles.calCellText,
                              isSelected && styles.calCellTextSelected,
                            ]}
                          >
                            {date.getDate()}
                          </Text>
                          {hasEventsOnDate ? (
                            <View style={[styles.calDot, isSelected && styles.calDotSelected]} />
                          ) : null}
                        </>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </AnimatedEntrance>
        )}

        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => bootstrapCalendarState(false)}
              tintColor={Colors.accent}
            />
          }
        >
          <AnimatedEntrance delay={120}>
            <View style={styles.statusBar}>
              <Text style={styles.statusLabel}>
                {permissionStatus === 'granted'
                  ? permissionMessage
                  : 'Calendar access is not enabled'}
              </Text>
              {permissionStatus === 'granted' && hasSelection ? (
                <Text style={styles.statusValue}>
                  {selectedCalendarIds.length} selected
                </Text>
              ) : null}
            </View>
          </AnimatedEntrance>

          {blockingEmptyState ? (
            blockingEmptyState
          ) : (
            <>
              {view === 'agenda' && (
                <>
                  {agendaDates.map((date, index) => {
                    const dateEvents = eventsByDate[date] || [];
                    const dateObj = new Date(`${date}T00:00:00`);
                    const isToday = date === todayLabel;
                    return (
                      <AnimatedEntrance key={date} delay={index * 60}>
                        <View style={styles.agendaDateGroup}>
                          <View style={styles.agendaDateHeader}>
                            <Text style={[styles.agendaDateNum, isToday && styles.agendaDateNumToday]}>
                              {dateObj.getDate()}
                            </Text>
                            <View>
                              <Text style={[styles.agendaWeekday, isToday && { color: Colors.accent }]}>
                                {DAYS_SHORT[dateObj.getDay()]}
                                {isToday ? ' · Today' : ''}
                              </Text>
                              <Text style={styles.agendaMonthYear}>
                                {MONTH_LABELS[dateObj.getMonth()]}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.agendaEventList}>
                            {dateEvents.map((event) => (
                              <TouchableOpacity
                                key={event.id}
                                onPress={() => setDetailEvent(event)}
                                activeOpacity={0.85}
                              >
                                <EventCard event={event} />
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      </AnimatedEntrance>
                    );
                  })}
                </>
              )}

              {view === 'day' && (
                <>
                  <View style={styles.dayNav}>
                    <TouchableOpacity
                      onPress={() => {
                        const prev = new Date(`${selectedDate}T00:00:00`);
                        prev.setDate(prev.getDate() - 1);
                        setSelectedDate(dateStr(prev));
                      }}
                    >
                      <Ionicons name="chevron-back" color={Colors.textSecondary} size={18} />
                    </TouchableOpacity>
                    <Text style={styles.dayNavLabel}>
                      {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        const next = new Date(`${selectedDate}T00:00:00`);
                        next.setDate(next.getDate() + 1);
                        setSelectedDate(dateStr(next));
                      }}
                    >
                      <Ionicons name="chevron-forward" color={Colors.textSecondary} size={18} />
                    </TouchableOpacity>
                  </View>
                  {selectedEvents.length ? (
                    timelineHours.map((hour) => {
                      const slotEvents = selectedEvents.filter((event) => {
                        const eventHour = new Date(event.startsAt).getHours();
                        return eventHour === hour;
                      });
                      return <TimelineSlot key={hour} hour={hour} events={slotEvents} />;
                    })
                  ) : (
                    <View style={styles.emptyDay}>
                      <Text style={styles.emptyDayText}>No events on this day</Text>
                      <Text style={styles.emptyDaySub}>Your selected calendars are quiet here.</Text>
                    </View>
                  )}
                </>
              )}

              {view === 'week' && (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.weekStrip}
                    contentContainerStyle={styles.weekStripContent}
                  >
                    {weekDates.map((weekDate) => {
                      const dateObj = new Date(`${weekDate}T00:00:00`);
                      const isSelected = weekDate === selectedDate;
                      const hasEventsOnDate = eventsByDate[weekDate]?.length > 0;
                      return (
                        <TouchableOpacity
                          key={weekDate}
                          style={[styles.weekCell, isSelected && styles.weekCellSelected]}
                          onPress={() => setSelectedDate(weekDate)}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.weekCellDay, isSelected && styles.weekCellDaySelected]}>
                            {DAYS_SHORT[dateObj.getDay()]}
                          </Text>
                          <Text style={[styles.weekCellNum, isSelected && styles.weekCellNumSelected]}>
                            {dateObj.getDate()}
                          </Text>
                          {hasEventsOnDate ? (
                            <View style={[styles.calDot, isSelected && styles.calDotSelected]} />
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {selectedEvents.length ? (
                    selectedEvents.map((event) => (
                      <TouchableOpacity
                        key={event.id}
                        onPress={() => setDetailEvent(event)}
                        activeOpacity={0.85}
                      >
                        <EventCard event={event} />
                      </TouchableOpacity>
                    ))
                  ) : (
                    <View style={styles.emptyDay}>
                      <Text style={styles.emptyDayText}>No events on this day</Text>
                      <Text style={styles.emptyDaySub}>Your selected calendars are quiet here.</Text>
                    </View>
                  )}
                </>
              )}
            </>
          )}

          <View style={{ height: 100 }} />
        </ScrollView>
      </View>

      <BottomSheet
        visible={isPickerOpen}
        onClose={() => {
          if (hasSelection) {
            setDraftCalendarIds(selectedCalendarIds);
            setIsPickerOpen(false);
          }
        }}
        title="Choose calendars"
      >
        <View style={styles.sheetContent}>
          <Text style={styles.sheetDescription}>
            ADAM reads only the calendars you select here.
          </Text>
          {availableCalendars.map((calendar) => {
            const isSelected = draftCalendarIds.includes(calendar.id);
            return (
              <TouchableOpacity
                key={calendar.id}
                style={[styles.calendarRow, isSelected && styles.calendarRowSelected]}
                onPress={() => toggleDraftCalendar(calendar.id)}
                activeOpacity={0.85}
              >
                <View style={styles.calendarRowMain}>
                  <View style={[styles.calendarSwatch, { backgroundColor: calendar.color }]} />
                  <View style={styles.calendarRowText}>
                    <Text style={styles.calendarRowTitle}>{calendar.title}</Text>
                    <Text style={styles.calendarRowMeta}>{calendar.source}</Text>
                  </View>
                </View>
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                  color={isSelected ? Colors.accent : Colors.textTertiary}
                  size={22}
                />
              </TouchableOpacity>
            );
          })}
          <Button
            label="Save selection"
            onPress={saveCalendarSelection}
            disabled={!draftCalendarIds.length}
            loading={isSavingPicker}
            fullWidth
            style={styles.saveButton}
          />
        </View>
      </BottomSheet>

      {detailEvent ? (
        <BottomSheet
          visible={!!detailEvent}
          onClose={() => setDetailEvent(null)}
          title="Event"
        >
          <View style={styles.sheetContent}>
            <View style={[styles.detailColorBar, { backgroundColor: detailEvent.color }]} />
            <Text style={styles.detailTitle}>{detailEvent.title}</Text>
            <Text style={styles.detailTime}>
              {detailEvent.startTime} - {detailEvent.endTime}
            </Text>
            {detailEvent.location ? (
              <Text style={styles.detailLocation}>{detailEvent.location}</Text>
            ) : null}
            {detailEvent.note ? (
              <Text style={styles.detailNote}>{detailEvent.note}</Text>
            ) : null}
            {detailEvent.attendeeNames.length ? (
              <View style={styles.attendeeBlock}>
                <Text style={styles.attendeeLabel}>Attendees</Text>
                <Text style={styles.attendeeText}>{detailEvent.attendeeNames.join(', ')}</Text>
              </View>
            ) : null}
            {detailEvent.notesSavedAt ? (
              <View style={styles.attendeeBlock}>
                <Text style={styles.attendeeLabel}>Saved notes</Text>
                <Text style={styles.attendeeText}>
                  {new Date(detailEvent.notesSavedAt).toLocaleString()}
                </Text>
                {detailEvent.notesFilePath ? (
                  <Text style={styles.detailPath}>{detailEvent.notesFilePath}</Text>
                ) : null}
              </View>
            ) : null}
            <Button
              label="Add notes"
              onPress={() => openNotesSheet(detailEvent)}
              fullWidth
              style={{ marginTop: Spacing.xl }}
            />
            <Button
              label="Close"
              variant="secondary"
              onPress={() => setDetailEvent(null)}
              fullWidth
              style={{ marginTop: Spacing.xxl }}
            />
          </View>
        </BottomSheet>
      ) : null}

      <BottomSheet
        visible={isNotesOpen}
        onClose={() => {
          setIsNotesOpen(false);
          setNotesEvent(null);
        }}
        title="Meeting notes"
      >
        <View style={styles.sheetContent}>
          <Text style={styles.sheetDescription}>
            Paste the meeting summary, choose where it belongs, then save it to your notes vault.
          </Text>
          <Input
            label="Summary"
            multiline
            numberOfLines={8}
            textAlignVertical="top"
            placeholder="Paste the Gemini meeting summary here"
            value={notesMarkdown}
            onChangeText={setNotesMarkdown}
            style={styles.notesInput}
          />

          <Text style={styles.optionLabel}>Context</Text>
          <View style={styles.optionGroup}>
            {jobContexts.map((context) => {
              const active = selectedContextSlug === context.slug;
              return (
                <TouchableOpacity
                  key={context.id}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => {
                    setSelectedContextSlug(context.slug);
                    setSelectedProjectId(null);
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                    {context.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.optionLabel}>Project</Text>
          <View style={styles.optionGroup}>
            <TouchableOpacity
              style={[styles.optionChip, selectedProjectId === null && styles.optionChipActive]}
              onPress={() => setSelectedProjectId(null)}
              activeOpacity={0.85}
            >
              <Text style={[styles.optionChipText, selectedProjectId === null && styles.optionChipTextActive]}>
                None
              </Text>
            </TouchableOpacity>
            {visibleProjects.slice(0, 8).map((project) => {
              const active = selectedProjectId === project.id;
              return (
                <TouchableOpacity
                  key={project.id}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => setSelectedProjectId(project.id)}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                    {project.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.toggleRow}
            onPress={() => setNotesOneOnOne((current) => !current)}
            activeOpacity={0.85}
          >
            <View>
              <Text style={styles.toggleTitle}>1-on-1</Text>
              <Text style={styles.toggleHint}>
                Save to the contact meeting log when there is a single matched attendee.
              </Text>
            </View>
            <Ionicons
              name={notesOneOnOne ? 'checkmark-circle' : 'ellipse-outline'}
              color={notesOneOnOne ? Colors.accent : Colors.textTertiary}
              size={22}
            />
          </TouchableOpacity>

          {notesError ? <Text style={styles.notesError}>{notesError}</Text> : null}

          <Button
            label="Save notes"
            onPress={saveMeetingNotes}
            loading={isSavingNotes}
            fullWidth
            style={styles.saveButton}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: Spacing.screen, paddingTop: Spacing.lg },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.lg,
    marginBottom: Spacing.lg,
    gap: Spacing.md,
  },
  screenTitle: { ...Typography.h1, color: Colors.textPrimary },
  screenSub: { ...Typography.body, color: Colors.textTertiary, marginTop: 4 },
  calendarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
  },
  calendarButtonText: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
  },
  viewToggle: {
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.lg,
  },

  miniCalendar: {
    marginHorizontal: Spacing.screen,
    backgroundColor: Colors.white,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  calNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  calNavLabel: { ...Typography.h4, color: Colors.textPrimary },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayLabel: {
    width: '14.28%',
    textAlign: 'center',
    ...Typography.labelSmall,
    color: Colors.textTertiary,
    paddingBottom: Spacing.sm,
  },
  calCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    gap: 2,
  },
  calCellSelected: {
    backgroundColor: Colors.accent,
  },
  calCellText: {
    ...Typography.bodySmall,
    color: Colors.textPrimary,
  },
  calCellTextSelected: {
    color: Colors.white,
    fontFamily: 'Inter-SemiBold',
  },
  calDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.accent,
  },
  calDotSelected: {
    backgroundColor: Colors.white,
  },

  statusBar: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  statusLabel: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    flex: 1,
  },
  statusValue: {
    ...Typography.labelCaps,
    color: Colors.accent,
  },

  emptyStateCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
    ...Shadows.sm,
  },
  emptyStateTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  emptyStateText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  emptyStateButton: {
    marginTop: Spacing.sm,
  },

  agendaDateGroup: { marginBottom: Spacing.xxl },
  agendaDateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  agendaDateNum: {
    fontFamily: 'Inter-Bold',
    fontSize: 28,
    color: Colors.textPrimary,
    lineHeight: 32,
    letterSpacing: -1,
    width: 40,
  },
  agendaDateNumToday: { color: Colors.accent },
  agendaWeekday: { ...Typography.bodyMedium, color: Colors.textPrimary },
  agendaMonthYear: { ...Typography.bodySmall, color: Colors.textTertiary },
  agendaEventList: { gap: Spacing.sm },

  eventCard: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  eventBody: { flex: 1, padding: Spacing.lg },
  eventHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: 4,
  },
  eventTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  eventAccentDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  eventTitle: { ...Typography.bodyMedium, color: Colors.textPrimary, flex: 1 },
  eventTypeBadge: {
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  eventTypeText: { ...Typography.labelSmall },
  eventTime: { ...Typography.bodySmall, color: Colors.textTertiary },
  eventLocation: { ...Typography.bodySmall, color: Colors.textTertiary, marginTop: 4 },
  eventNote: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 4,
    fontStyle: 'italic',
  },

  dayNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  dayNavLabel: { ...Typography.h4, color: Colors.textPrimary },
  timeSlot: {
    flexDirection: 'row',
    minHeight: 56,
    gap: Spacing.md,
    marginBottom: 2,
  },
  timeLabel: {
    width: 52,
    ...Typography.labelSmall,
    color: Colors.textTertiary,
    textAlign: 'right',
    paddingTop: 2,
  },
  timeSlotContent: {
    flex: 1,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 4,
  },
  timeSlotLine: {},
  timeBlock: {
    borderRadius: Radius.sm,
    padding: Spacing.sm,
    marginBottom: 4,
  },
  timeBlockTitle: {
    ...Typography.bodySmallMedium,
  },
  timeBlockTime: {
    ...Typography.labelSmall,
    marginTop: 2,
  },

  weekStrip: { marginBottom: Spacing.lg },
  weekStripContent: { gap: Spacing.sm, paddingHorizontal: 2 },
  weekCell: {
    alignItems: 'center',
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    minWidth: 44,
    gap: 2,
  },
  weekCellSelected: { backgroundColor: Colors.accent },
  weekCellDay: { ...Typography.labelSmall, color: Colors.textTertiary },
  weekCellDaySelected: { color: 'rgba(255,255,255,0.7)' },
  weekCellNum: { ...Typography.bodyMedium, color: Colors.textPrimary },
  weekCellNumSelected: { color: Colors.white },

  emptyDay: {
    paddingVertical: Spacing.xxxl,
    alignItems: 'center',
  },
  emptyDayText: { ...Typography.h4, color: Colors.textPrimary, marginBottom: Spacing.sm },
  emptyDaySub: { ...Typography.body, color: Colors.textTertiary },

  sheetContent: { paddingHorizontal: Spacing.xl },
  sheetDescription: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },
  notesInput: {
    minHeight: 160,
  },
  optionLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  optionGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  optionChipActive: {
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
  },
  optionChipText: {
    ...Typography.bodySmallMedium,
    color: Colors.textSecondary,
  },
  optionChipTextActive: {
    color: Colors.accent,
  },
  calendarRow: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  calendarRowSelected: {
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
  },
  calendarRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    flex: 1,
  },
  calendarSwatch: {
    width: 12,
    height: 12,
    borderRadius: 999,
  },
  calendarRowText: {
    flex: 1,
  },
  calendarRowTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  calendarRowMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  saveButton: {
    marginTop: Spacing.md,
  },
  toggleRow: {
    marginTop: Spacing.xl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  toggleTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  toggleHint: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 4,
    maxWidth: 240,
  },
  notesError: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.md,
  },

  detailColorBar: {
    height: 4,
    borderRadius: 2,
    width: 48,
    marginBottom: Spacing.lg,
  },
  detailTitle: { ...Typography.h3, color: Colors.textPrimary, marginBottom: Spacing.sm },
  detailTime: { ...Typography.body, color: Colors.textSecondary, marginBottom: Spacing.sm },
  detailLocation: { ...Typography.body, color: Colors.textSecondary, marginBottom: Spacing.sm },
  detailNote: { ...Typography.body, color: Colors.textTertiary, fontStyle: 'italic' },
  detailPath: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 4,
  },
  attendeeBlock: {
    marginTop: Spacing.lg,
  },
  attendeeLabel: {
    ...Typography.labelCaps,
    color: Colors.textTertiary,
    marginBottom: Spacing.xs,
  },
  attendeeText: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
});

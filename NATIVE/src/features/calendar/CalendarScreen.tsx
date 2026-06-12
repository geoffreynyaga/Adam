import { Ionicons } from '@expo/vector-icons';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { GetAllPendingSuggestionsAPI, SaveMeetingNotesAPI, SyncMeetingsAPI } from '@/api/calendar';
import { GetJobContextsAPI } from '@/api/contexts';
import { GetProjectsAPI } from '@/api/tasks';
import { getFromSecureStore, saveToSecureStore } from '@/api/utils';
import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors } from '@/constants/theme';

import { CalendarPickerSheet } from './components/CalendarPickerSheet';
import { EventCard } from './components/EventCard';
import { EventDetailSheet } from './components/EventDetailSheet';
import { MeetingNotesSheet } from './components/MeetingNotesSheet';
import { PendingSuggestionsScreen } from './components/PendingSuggestionsScreen';
import { useCalendarPermission } from './hooks/useCalendarPermission';
import { styles } from './styles';
import type { CalendarView, DeviceCalendarSummary, DeviceEvent, JobContext, ProjectOption } from './types';
import {
  DAYS_SHORT,
  MONTH_LABELS,
  buildWeekDates,
  buildDefaultWorkweekRange,
  calendarColor,
  dateStr,
  eventTypeFor,
  extractMeetingUrl,
  extractOrganizerEmail,
  formatTime,
} from './utils';

const DEFAULT_PERMISSION_MESSAGE =
  'ADAM needs calendar access before it can show your agenda.';

/**
 * Native calendar tab screen backed by Expo Calendar plus staged backend sync.
 */
export function CalendarScreen() {
  const today = useMemo(() => new Date(), []);
  const [view, setView] = useState<CalendarView>('agenda');
  const [selectedDate, setSelectedDate] = useState(dateStr(today));
  const [detailEvent, setDetailEvent] = useState<DeviceEvent | null>(null);
  const [notesEvent, setNotesEvent] = useState<DeviceEvent | null>(null);
  const { status: permissionStatus, setStatus: setPermissionStatus } = useCalendarPermission();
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
  const [notesIsRecurring, setNotesIsRecurring] = useState(false);
  const [notesError, setNotesError] = useState('');
  const [notesCustomPath, setNotesCustomPath] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [showSuggestions, setShowSuggestions] = useState(false);

  /**
   * Reads native device events for the current workweek, then upserts them into staging.
   */
  const loadEventsForSelection = async (
    calendarIds: string[],
    calendars = availableCalendars
  ) => {
    if (!calendarIds.length) {
      setEvents([]);
      return;
    }

    const { rangeStart, rangeEnd } = buildDefaultWorkweekRange(new Date());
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
        const attendeeNames = attendeesJson.map(
          (attendee) => attendee.name || attendee.email || 'Unknown attendee'
        );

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

    const weekdayEvents = normalizedEvents.filter((event) => {
      const eventDay = new Date(event.startsAt).getDay();
      return eventDay >= 1 && eventDay <= 5;
    });

    weekdayEvents.sort((left, right) => {
      const dateCompare = left.date.localeCompare(right.date);
      if (dateCompare !== 0) return dateCompare;
      return left.startTime.localeCompare(right.startTime);
    });

    try {
      const syncedMeetings = await SyncMeetingsAPI(
        weekdayEvents.map((event) => ({
          device_event_id: event.id,
          device_calendar_id: event.calendarId,
          device_calendar_title:
            calendars.find((calendar) => calendar.id === event.calendarId)?.title ?? '',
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

      const syncedByDeviceId = new Map(
        syncedMeetings.map((meeting) => [meeting.device_event_id, meeting])
      );

      setEvents(
        weekdayEvents.map((event) => {
          const synced = syncedByDeviceId.get(event.id);
          if (!synced) return event;

          return {
            ...event,
            stagedEventId: synced.id,
            backendMeetingId: synced.confirmed_meeting_id ?? undefined,
            notesSavedAt: synced.notes_saved_at ?? undefined,
            notesFilePath: synced.notes_file_path || undefined,
            suggestedIsRecurring: synced.suggested_is_recurring,
            isDone: synced.is_done,
          };
        })
      );
    } catch (error) {
      console.log('Calendar meeting sync failed', error);
      setEvents(weekdayEvents);
    }
  };

  /**
   * Bootstraps permission state, selected calendars, and the default workweek payload.
   */
  const bootstrapCalendarState = async (requestPermission = false) => {
    setIsRefreshing(true);

    try {
      const permission = requestPermission
        ? await Calendar.requestCalendarPermissionsAsync()
        : await Calendar.getCalendarPermissionsAsync();
      setPermissionStatus(permission.status as any);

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
        .sort((left, right) => left.title.localeCompare(right.title));

      setAvailableCalendars(normalizedCalendars);

      const storedIdsRaw = await getFromSecureStore('calendarIds');
      const storedIds = storedIdsRaw ? (JSON.parse(storedIdsRaw) as string[]) : [];
      const validIds = storedIds.filter((id) =>
        normalizedCalendars.some((calendar) => calendar.id === id)
      );

      setSelectedCalendarIds(validIds);
      setDraftCalendarIds(validIds);

      if (!validIds.length) {
        setEvents([]);
        setIsPickerOpen(true);
        setPermissionMessage('Pick which calendars ADAM should read.');
        return;
      }

      setPermissionMessage(
        `Showing ${validIds.length} selected calendar${validIds.length === 1 ? '' : 's'}.`
      );
      await loadEventsForSelection(validIds, normalizedCalendars);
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
    GetAllPendingSuggestionsAPI()
      .then((data) => setPendingCount(data.length))
      .catch(() => {});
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
    loadEventsForSelection(selectedCalendarIds).catch((error) => {
      console.log('Calendar month refresh failed', error);
    });
  }, [selectedCalendarIds, permissionStatus, availableCalendars]);

  const selectedEvents = useMemo(
    () => events.filter((event) => event.date === selectedDate),
    [events, selectedDate]
  );

  const eventsByDate = useMemo(
    () =>
      events.reduce<Record<string, DeviceEvent[]>>((accumulator, event) => {
        if (!accumulator[event.date]) accumulator[event.date] = [];
        accumulator[event.date].push(event);
        return accumulator;
      }, {}),
    [events]
  );
  const agendaDates = useMemo(() => [...new Set(events.map((event) => event.date))].sort(), [events]);
  const weekDates = useMemo(() => buildWeekDates(selectedDate), [selectedDate]);
  const todayLabel = dateStr(new Date());
  const hasSelection = selectedCalendarIds.length > 0;

  const requestPermission = async () => {
    await bootstrapCalendarState(true);
  };

  if (showSuggestions) {
    return (
      <PendingSuggestionsScreen
        onBack={() => {
          setShowSuggestions(false);
          // Refresh pending count after acting on suggestions
          GetAllPendingSuggestionsAPI().then((d) => setPendingCount(d.length)).catch(() => {});
        }}
      />
    );
  }

  /**
   * Opens the note capture sheet seeded from the tapped event.
   */
  const openNotesSheet = (event: DeviceEvent) => {
    setNotesEvent(event);
    setSelectedContextSlug(jobContexts.length === 1 ? jobContexts[0].slug : selectedContextSlug);
    setSelectedProjectId(null);
    setNotesOneOnOne(event.attendeeNames.length === 1);
    setNotesIsRecurring(event.suggestedIsRecurring ?? false);
    setNotesMarkdown('');
    setNotesError('');
    setNotesCustomPath('');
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

  /**
   * Persists the chosen device calendars and reloads the visible month.
   */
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
      await loadEventsForSelection(draftCalendarIds);
    } finally {
      setIsSavingPicker(false);
    }
  };

  /**
   * Saves notes for the staged event, promoting it to a confirmed meeting.
   */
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
        is_recurring: notesIsRecurring,
        ...(notesCustomPath ? { notes_file_path: notesCustomPath } : {}),
      });

      const savedContextSlug = saved.job_context?.slug ?? undefined;
      setEvents((current) =>
        current.map((event) =>
          event.id === notesEvent.id
            ? {
                ...event,
                stagedEventId: notesEvent.stagedEventId,
                backendMeetingId: saved.id,
                notesSavedAt: saved.notes_saved_at ?? undefined,
                notesFilePath: saved.notes_file_path || undefined,
                isDone: saved.is_done,
                jobContextSlug: savedContextSlug,
                counterparties: saved.counterparties ?? [],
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
              isDone: saved.is_done,
              jobContextSlug: savedContextSlug,
              counterparties: saved.counterparties ?? [],
            }
          : current
      );
      const updatedEvent: typeof notesEvent = {
        ...notesEvent,
        backendMeetingId: saved.id,
        notesSavedAt: saved.notes_saved_at ?? undefined,
        notesFilePath: saved.notes_file_path || undefined,
        isDone: saved.is_done,
        jobContextSlug: savedContextSlug,
        counterparties: saved.counterparties ?? [],
      };
      setIsNotesOpen(false);
      setNotesEvent(null);
      setNotesMarkdown('');
      setDetailEvent(updatedEvent);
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
          <Button label="Allow calendar access" onPress={requestPermission} fullWidth style={styles.emptyStateButton} />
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
          <Button label="Choose calendars" onPress={() => setIsPickerOpen(true)} fullWidth style={styles.emptyStateButton} />
        </View>
      );
    }

    if (!events.length) {
      return (
        <View style={styles.emptyStateCard}>
          <Text style={styles.emptyStateTitle}>No events in this workweek</Text>
          <Text style={styles.emptyStateText}>
            Your selected calendars are connected, but there are no weekday events in the current workweek window.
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
                {MONTH_LABELS[today.getMonth()]} {today.getFullYear()}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                style={styles.calendarButton}
                onPress={() => setShowSuggestions(true)}
                activeOpacity={0.85}
              >
                <View>
                  <Ionicons name="bulb-outline" color={Colors.accent} size={18} />
                  {pendingCount > 0 ? (
                    <View style={badgeStyle.dot}>
                      <Text style={badgeStyle.dotText}>{pendingCount > 9 ? '9+' : pendingCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.calendarButtonText}>Actions</Text>
              </TouchableOpacity>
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
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance delay={60}>
          <SegmentedControl
            segments={[
              { key: 'agenda', label: 'Agenda' },
              { key: 'week', label: 'Week' },
            ]}
            selectedKey={view}
            onChange={(value) => setView(value as CalendarView)}
            style={styles.viewToggle}
          />
        </AnimatedEntrance>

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
                <Text style={styles.statusValue}>{selectedCalendarIds.length} selected</Text>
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
                              <Text style={styles.agendaMonthYear}>{MONTH_LABELS[dateObj.getMonth()]}</Text>
                            </View>
                          </View>
                          <View style={styles.agendaEventList}>
                            {dateEvents.map((event) => (
                              <TouchableOpacity key={event.id} onPress={() => setDetailEvent(event)} activeOpacity={0.85}>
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
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {selectedEvents.length ? (
                    <View style={styles.agendaEventList}>
                      {selectedEvents.map((event) => (
                        <TouchableOpacity key={event.id} onPress={() => setDetailEvent(event)} activeOpacity={0.85}>
                          <EventCard event={event} />
                        </TouchableOpacity>
                      ))}
                    </View>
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

      <CalendarPickerSheet
        visible={isPickerOpen}
        hasSelection={hasSelection}
        selectedCalendarIds={selectedCalendarIds}
        draftCalendarIds={draftCalendarIds}
        calendars={availableCalendars}
        isSaving={isSavingPicker}
        onClose={() => {
          if (hasSelection) {
            setDraftCalendarIds(selectedCalendarIds);
            setIsPickerOpen(false);
          }
        }}
        onToggleCalendar={toggleDraftCalendar}
        onSave={saveCalendarSelection}
      />

      <EventDetailSheet
        event={detailEvent}
        onClose={() => setDetailEvent(null)}
        onOpenNotes={openNotesSheet}
        onSuggestionActioned={() => bootstrapCalendarState(false)}
        defaultContextSlug={selectedContextSlug ?? undefined}
      />

      <MeetingNotesSheet
        visible={isNotesOpen}
        event={notesEvent}
        contexts={jobContexts}
        projects={projects}
        selectedContextSlug={selectedContextSlug}
        selectedProjectId={selectedProjectId}
        notesOneOnOne={notesOneOnOne}
        notesIsRecurring={notesIsRecurring}
        notesMarkdown={notesMarkdown}
        notesError={notesError}
        isSaving={isSavingNotes}
        pathOverride={notesCustomPath}
        onClose={() => {
          setIsNotesOpen(false);
          setNotesEvent(null);
        }}
        onChangeNotes={setNotesMarkdown}
        onSelectContext={(slug) => {
          setSelectedContextSlug(slug);
          setSelectedProjectId(null);
        }}
        onSelectProject={setSelectedProjectId}
        onSetOneOnOne={setNotesOneOnOne}
        onSetIsRecurring={setNotesIsRecurring}
        onSetPathOverride={setNotesCustomPath}
        onSave={saveMeetingNotes}
      />
    </SafeAreaView>
  );
}

const badgeStyle = StyleSheet.create({
  dot: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  dotText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 12,
  },
});

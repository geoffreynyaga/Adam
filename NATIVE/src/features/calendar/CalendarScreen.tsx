import { Ionicons } from '@expo/vector-icons';
import * as Calendar from 'expo-calendar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SaveMeetingNotesAPI, SyncMeetingsAPI } from '@/api/calendar';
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
import { MiniCalendar } from './components/MiniCalendar';
import { TimelineSlot } from './components/TimelineSlot';
import { styles } from './styles';
import type { CalendarView, DeviceCalendarSummary, DeviceEvent, JobContext, ProjectOption } from './types';
import {
  DAYS_SHORT,
  MONTH_LABELS,
  buildTimelineHours,
  buildWeekDates,
  buildDefaultWorkweekRange,
  calendarColor,
  dateStr,
  eventTypeFor,
  extractMeetingUrl,
  extractOrganizerEmail,
  formatTime,
  getDates,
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

  const dates = getDates(calYear, calMonth);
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
  const timelineHours = useMemo(() => buildTimelineHours(), []);
  const todayLabel = dateStr(new Date());
  const hasSelection = selectedCalendarIds.length > 0;

  const requestPermission = async () => {
    await bootstrapCalendarState(true);
  };

  /**
   * Opens the note capture sheet seeded from the tapped event.
   */
  const openNotesSheet = (event: DeviceEvent) => {
    setNotesEvent(event);
    setSelectedContextSlug(jobContexts.length === 1 ? jobContexts[0].slug : selectedContextSlug);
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
            onChange={(value) => setView(value as CalendarView)}
            style={styles.viewToggle}
          />
        </AnimatedEntrance>

        {(view === 'agenda' || view === 'week') && (
          <AnimatedEntrance delay={100}>
            <MiniCalendar
              year={calYear}
              month={calMonth}
              dates={dates}
              selectedDate={selectedDate}
              eventsByDate={eventsByDate}
              onSelectDate={setSelectedDate}
              onPreviousMonth={() => {
                if (calMonth === 0) {
                  setCalMonth(11);
                  setCalYear((year) => year - 1);
                } else {
                  setCalMonth((month) => month - 1);
                }
              }}
              onNextMonth={() => {
                if (calMonth === 11) {
                  setCalMonth(0);
                  setCalYear((year) => year + 1);
                } else {
                  setCalMonth((month) => month + 1);
                }
              }}
            />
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
                      const slotEvents = selectedEvents.filter(
                        (event) => new Date(event.startsAt).getHours() === hour
                      );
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
                          {hasEventsOnDate ? <View style={[styles.calDot, isSelected && styles.calDotSelected]} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {selectedEvents.length ? (
                    selectedEvents.map((event) => (
                      <TouchableOpacity key={event.id} onPress={() => setDetailEvent(event)} activeOpacity={0.85}>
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
      />

      <MeetingNotesSheet
        visible={isNotesOpen}
        event={notesEvent}
        contexts={jobContexts}
        projects={projects}
        selectedContextSlug={selectedContextSlug}
        selectedProjectId={selectedProjectId}
        notesOneOnOne={notesOneOnOne}
        notesMarkdown={notesMarkdown}
        notesError={notesError}
        isSaving={isSavingNotes}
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
        onToggleOneOnOne={() => setNotesOneOnOne((current) => !current)}
        onSave={saveMeetingNotes}
      />
    </SafeAreaView>
  );
}

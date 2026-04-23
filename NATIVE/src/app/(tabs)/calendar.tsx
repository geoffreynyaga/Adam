import { CALENDAR_EVENTS, CalendarEvent } from '@/data/mock';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import React, { useState } from 'react';
import {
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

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

function EventCard({ event }: { event: CalendarEvent }) {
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
          {isDeadline ? `Due ${event.startTime}` : `${event.startTime} – ${event.endTime}`}
        </Text>
        {event.location && (
          <Text style={styles.eventLocation}>{event.location}</Text>
        )}
        {event.note && (
          <Text style={styles.eventNote}>{event.note}</Text>
        )}
      </View>
    </View>
  );
}

function TimelineSlot({ hour, events }: { hour: number; events: CalendarEvent[] }) {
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
              {ev.startTime} – {ev.endTime}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState('agenda');
  const [selectedDate, setSelectedDate] = useState('2026-04-23');
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(3); // April
  const [addSheet, setAddSheet] = useState(false);
  const [detailEvent, setDetailEvent] = useState<CalendarEvent | null>(null);

  const selectedEvents = CALENDAR_EVENTS.filter((e) => e.date === selectedDate);
  const dates = getDates(calYear, calMonth);

  const eventsByDate = CALENDAR_EVENTS.reduce<Record<string, CalendarEvent[]>>(
    (acc, ev) => {
      if (!acc[ev.date]) acc[ev.date] = [];
      acc[ev.date].push(ev);
      return acc;
    },
    {}
  );

  const agendaDates = [...new Set(CALENDAR_EVENTS.map((e) => e.date))].sort();

  // Week view: get Mon–Sun for selected date
  const selDateObj = new Date(selectedDate + 'T00:00:00');
  const dayOfWeek = selDateObj.getDay();
  const weekStart = new Date(selDateObj);
  weekStart.setDate(selDateObj.getDate() - dayOfWeek);
  const weekDates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    weekDates.push(dateStr(d));
  }

  // Timeline slots 8–20
  const timelineHours = Array.from({ length: 13 }, (_, i) => i + 8);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.container}>
        {/* Header */}
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View>
              <Text style={styles.screenTitle}>Calendar</Text>
              <Text style={styles.screenSub}>
                {MONTH_LABELS[calMonth]} {calYear}
              </Text>
            </View>
          </View>
        </AnimatedEntrance>

        {/* View Toggle */}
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

        {/* Mini calendar (agenda + week view) */}
        {(view === 'agenda' || view === 'week') && (
          <AnimatedEntrance delay={100}>
            <View style={styles.miniCalendar}>
              <View style={styles.calNav}>
                <TouchableOpacity
                  onPress={() => {
                    if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); }
                    else setCalMonth(m => m - 1);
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
                    if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); }
                    else setCalMonth(m => m + 1);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="chevron-forward" color={Colors.textSecondary} size={18} />
                </TouchableOpacity>
              </View>

              <View style={styles.calGrid}>
                {DAYS_SHORT.map((d) => (
                  <Text key={d} style={styles.calDayLabel}>{d}</Text>
                ))}
                {dates.map((d, i) => {
                  const ds = dateStr(d);
                  const isSelected = ds === selectedDate;
                  const hasEvents = ds && eventsByDate[ds]?.length > 0;
                  const isEmpty = !d.getFullYear();
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[
                        styles.calCell,
                        isSelected && styles.calCellSelected,
                      ]}
                      onPress={() => !isEmpty && setSelectedDate(ds)}
                      disabled={isEmpty}
                      activeOpacity={0.7}
                    >
                      {!isEmpty && (
                        <>
                          <Text
                            style={[
                              styles.calCellText,
                              isSelected && styles.calCellTextSelected,
                            ]}
                          >
                            {d.getDate()}
                          </Text>
                          {hasEvents && (
                            <View
                              style={[
                                styles.calDot,
                                isSelected && styles.calDotSelected,
                              ]}
                            />
                          )}
                        </>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </AnimatedEntrance>
        )}

        {/* Content */}
        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {view === 'agenda' && (
            <>
              {agendaDates.map((date, di) => {
                const evs = eventsByDate[date] || [];
                const dateObj = new Date(date + 'T00:00:00');
                const isToday = date === '2026-04-23';
                return (
                  <AnimatedEntrance key={date} delay={di * 60}>
                    <View style={styles.agendaDateGroup}>
                      <View style={styles.agendaDateHeader}>
                        <Text style={[styles.agendaDateNum, isToday && styles.agendaDateNumToday]}>
                          {dateObj.getDate()}
                        </Text>
                        <View>
                          <Text style={[styles.agendaWeekday, isToday && { color: Colors.accent }]}>
                            {DAYS_SHORT[dateObj.getDay()]}
                            {isToday && ' · Today'}
                          </Text>
                          <Text style={styles.agendaMonthYear}>
                            {MONTH_LABELS[dateObj.getMonth()]}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.agendaEventList}>
                        {evs.map((ev) => (
                          <TouchableOpacity
                            key={ev.id}
                            onPress={() => setDetailEvent(ev)}
                            activeOpacity={0.85}
                          >
                            <EventCard event={ev} />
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
              {/* Day nav */}
              <View style={styles.dayNav}>
                <TouchableOpacity>
                  <Ionicons name="chevron-back" color={Colors.textSecondary} size={18} />
                </TouchableOpacity>
                <Text style={styles.dayNavLabel}>
                  {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                </Text>
                <TouchableOpacity>
                  <Ionicons name="chevron-forward" color={Colors.textSecondary} size={18} />
                </TouchableOpacity>
              </View>
              {timelineHours.map((h) => {
                const slotEvents = selectedEvents.filter((ev) => {
                  const evH = parseInt(ev.startTime.split(':')[0]);
                  return evH === h;
                });
                return (
                  <TimelineSlot key={h} hour={h} events={slotEvents} />
                );
              })}
            </>
          )}

          {view === 'week' && (
            <>
              {/* Week strip */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.weekStrip}
                contentContainerStyle={styles.weekStripContent}
              >
                {weekDates.map((wd) => {
                  const d = new Date(wd + 'T00:00:00');
                  const isSelected = wd === selectedDate;
                  const hasEv = eventsByDate[wd]?.length > 0;
                  return (
                    <TouchableOpacity
                      key={wd}
                      style={[styles.weekCell, isSelected && styles.weekCellSelected]}
                      onPress={() => setSelectedDate(wd)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.weekCellDay, isSelected && styles.weekCellDaySelected]}>
                        {DAYS_SHORT[d.getDay()]}
                      </Text>
                      <Text style={[styles.weekCellNum, isSelected && styles.weekCellNumSelected]}>
                        {d.getDate()}
                      </Text>
                      {hasEv && (
                        <View style={[styles.calDot, isSelected && styles.calDotSelected]} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {selectedEvents.length === 0 ? (
                <View style={styles.emptyDay}>
                  <Text style={styles.emptyDayText}>No events on this day</Text>
                  <Text style={styles.emptyDaySub}>A clear day. Rare and precious.</Text>
                </View>
              ) : (
                selectedEvents.map((ev) => (
                  <TouchableOpacity
                    key={ev.id}
                    onPress={() => setDetailEvent(ev)}
                    activeOpacity={0.85}
                  >
                    <EventCard event={ev} />
                  </TouchableOpacity>
                ))
              )}
            </>
          )}

          {/* Integration Placeholder */}
          <AnimatedEntrance delay={200}>
            <View style={styles.integrationPlaceholder}>
              <Text style={styles.integrationLabel}>CONNECT CALENDARS</Text>
              <Text style={styles.integrationSub}>
                Google Calendar, Apple Calendar, and Outlook sync coming soon.
              </Text>
              <TouchableOpacity style={styles.integrationBtn}>
                <Text style={styles.integrationBtnText}>Configure integrations</Text>
              </TouchableOpacity>
            </View>
          </AnimatedEntrance>

          <View style={{ height: 100 }} />
        </ScrollView>

        <TouchableOpacity
          style={[styles.floatingAddBtn, { bottom: insets.bottom + Spacing.xl }]}
          onPress={() => setAddSheet(true)}
          activeOpacity={0.9}
        >
          <Ionicons name="add" color={Colors.white} size={24} />
        </TouchableOpacity>
      </View>

      {/* Add Event Sheet */}
      <BottomSheet visible={addSheet} onClose={() => setAddSheet(false)} title="Add Event">
        <View style={styles.sheetContent}>
          <Input label="Event title" placeholder="Name this event" />
          <Input label="Date" placeholder="April 23, 2026" containerStyle={{ marginTop: Spacing.lg }} />
          <View style={styles.timeRow}>
            <Input label="Start" placeholder="09:00" containerStyle={{ flex: 1 }} />
            <Input label="End" placeholder="10:00" containerStyle={{ flex: 1 }} />
          </View>
          <Input label="Location" placeholder="Where? (optional)" containerStyle={{ marginTop: Spacing.lg }} />
          <Button label="Add Event" onPress={() => setAddSheet(false)} fullWidth style={{ marginTop: Spacing.xl }} />
        </View>
      </BottomSheet>

      {/* Event Detail Sheet */}
      {detailEvent && (
        <BottomSheet
          visible={!!detailEvent}
          onClose={() => setDetailEvent(null)}
          title="Event"
        >
          <View style={styles.sheetContent}>
            <View style={[styles.detailColorBar, { backgroundColor: detailEvent.color }]} />
            <Text style={styles.detailTitle}>{detailEvent.title}</Text>
            <Text style={styles.detailTime}>
              {detailEvent.startTime} – {detailEvent.endTime}
            </Text>
            {detailEvent.location && (
              <Text style={styles.detailLocation}>{detailEvent.location}</Text>
            )}
            {detailEvent.note && (
              <Text style={styles.detailNote}>{detailEvent.note}</Text>
            )}
            <Button
              label="Edit Event"
              variant="secondary"
              onPress={() => setDetailEvent(null)}
              fullWidth
              style={{ marginTop: Spacing.xxl }}
            />
          </View>
        </BottomSheet>
      )}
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
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  screenTitle: { ...Typography.h1, color: Colors.textPrimary },
  screenSub: { ...Typography.body, color: Colors.textTertiary, marginTop: 4 },
  viewToggle: {
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.lg,
  },

  // Mini Calendar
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
    width: 4, height: 4, borderRadius: 2,
    backgroundColor: Colors.accent,
  },
  calDotSelected: {
    backgroundColor: Colors.white,
  },

  // Agenda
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

  // Event Card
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

  // Day view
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

  // Week view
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

  // Integration
  integrationPlaceholder: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    padding: Spacing.xl,
    marginTop: Spacing.lg,
    gap: Spacing.sm,
  },
  integrationLabel: { ...Typography.labelCaps, color: Colors.textTertiary },
  integrationSub: { ...Typography.body, color: Colors.textSecondary },
  integrationBtn: { marginTop: Spacing.sm },
  integrationBtnText: { ...Typography.bodyMedium, color: Colors.accent },

  sheetContent: { paddingHorizontal: Spacing.xl },
  timeRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.lg,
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
  floatingAddBtn: {
    position: 'absolute',
    right: Spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.accent,
  },
});

import { Ionicons } from '@expo/vector-icons';
import { CALENDAR_EVENTS, INBOX_ITEMS, NOTIFICATIONS, TASKS } from '@/data/mock';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import React, { useState } from 'react';

import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FAB, type FABAction } from '@/components/ui/FAB';
import { Input } from '@/components/ui/Input';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const INBOX_GROUPS = [
  {
    key: 'needs_attention',
    label: 'Needs Attention',
    color: Colors.error,
  },
  {
    key: 'follow_up',
    label: 'Follow Up',
    color: Colors.warning,
  },
  {
    key: 'review_later',
    label: 'Review Later',
    color: Colors.info,
  },
] as const;

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function getPriorityColor(priority: 'high' | 'medium' | 'low') {
  if (priority === 'high') return Colors.priorityHigh;
  if (priority === 'medium') return Colors.priorityMedium;
  return Colors.priorityLow;
}

function AccordionHeader({
  eyebrow,
  title,
  meta,
  open,
  onPress,
}: {
  eyebrow: string;
  title: string;
  meta: string;
  open: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.accordionHeader} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.accordionHeaderText}>
        <Text style={styles.sectionLabel}>{eyebrow}</Text>
        <Text style={styles.accordionTitle}>{title}</Text>
        <Text style={styles.accordionMeta}>{meta}</Text>
      </View>
      <View style={[styles.chevronWrap, open && styles.chevronWrapOpen]}>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          color={open ? Colors.accent : Colors.textTertiary}
          size={16}
        />
      </View>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const [expenseSheet, setExpenseSheet] = useState(false);
  const [taskSheet, setTaskSheet] = useState(false);
  const [eventSheet, setEventSheet] = useState(false);
  const [noteSheet, setNoteSheet] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(true);
  const [tasksOpen, setTasksOpen] = useState(true);

  const now = new Date();
  const dateLabel = `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;

  const topTasks = TASKS.filter((t) => t.status !== 'completed' && t.status !== 'stale').slice(0, 3);
  const extraTaskCount = Math.max(
    TASKS.filter((t) => t.status !== 'completed' && t.status !== 'stale').length - topTasks.length,
    0
  );
  const todayEvents = CALENDAR_EVENTS.filter((e) => e.date === '2026-04-23');
  const unreadCount = NOTIFICATIONS.filter((n) => !n.isRead).length;
  const inboxPreview = INBOX_ITEMS.slice(0, 3);
  const inboxCount = INBOX_ITEMS.length;

  const fabActions: FABAction[] = [
    { label: 'Add expense', icon: 'card-outline', onPress: () => setExpenseSheet(true) },
    { label: 'Add task', icon: 'checkmark-circle-outline', onPress: () => setTaskSheet(true) },
    { label: 'Add event', icon: 'calendar-outline', onPress: () => setEventSheet(true) },
    { label: 'Capture note', icon: 'document-text-outline', onPress: () => setNoteSheet(true) },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.greeting}>{getGreeting()}, Jordan</Text>
              <Text style={styles.date}>{dateLabel}</Text>
            </View>
            <TouchableOpacity style={styles.bellBtn} onPress={() => router.push('/(tabs)/inbox')}>
              <Ionicons name="notifications-outline" color={Colors.textSecondary} size={22} />
              {unreadCount > 0 && <View style={styles.badge} />}
            </TouchableOpacity>
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance delay={70}>
          <Card style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroDot} />
              <Text style={styles.heroLabel}>HOME</Text>
            </View>
            <Text style={styles.heroTitle}>Clear inputs. Fewer decisions. Calm momentum.</Text>
            <Text style={styles.heroBody}>
              Start with what needs your attention, then move into the next few meaningful steps.
            </Text>
          </Card>
        </AnimatedEntrance>

        <AnimatedEntrance delay={140}>
          <Card style={styles.section}>
            <AccordionHeader
              eyebrow="INBOX"
              title={`${inboxCount} captured item${inboxCount === 1 ? '' : 's'}`}
              meta={`${unreadCount} unread notification${unreadCount === 1 ? '' : 's'} in the background`}
              open={inboxOpen}
              onPress={() => setInboxOpen((prev) => !prev)}
            />

            {inboxOpen && (
              <View style={styles.accordionBody}>
                <View style={styles.summaryChips}>
                  {INBOX_GROUPS.map((group) => {
                    const count = INBOX_ITEMS.filter((item) => item.group === group.key).length;
                    return (
                      <View key={group.key} style={styles.summaryChip}>
                        <View style={[styles.summaryChipDot, { backgroundColor: group.color }]} />
                        <Text style={styles.summaryChipText}>
                          {group.label} {count}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.stackList}>
                  {inboxPreview.map((item, index) => (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.inboxRow, index < inboxPreview.length - 1 && styles.rowDivider]}
                      activeOpacity={0.82}
                      onPress={() => router.push('/(tabs)/inbox')}
                    >
                      <View style={styles.inboxRowIcon}>
                        <Ionicons name="ellipse" color={Colors.accent} size={8} />
                      </View>
                      <View style={styles.inboxRowContent}>
                        <Text style={styles.inboxRowTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.inboxRowMeta}>
                          {item.group.replace('_', ' ')} · {item.createdAt}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={styles.inlineAction}
                  activeOpacity={0.8}
                  onPress={() => router.push('/(tabs)/inbox')}
                >
                  <Text style={styles.inlineActionText}>Open Inbox</Text>
                  <Ionicons name="arrow-forward" color={Colors.accent} size={14} />
                </TouchableOpacity>
              </View>
            )}
          </Card>
        </AnimatedEntrance>

        <AnimatedEntrance delay={210}>
          <Card style={styles.section}>
            <AccordionHeader
              eyebrow="TASKS"
              title={`${topTasks.length} next step${topTasks.length === 1 ? '' : 's'}`}
              meta={extraTaskCount > 0 ? `${extraTaskCount} more waiting behind these` : 'A focused list for now'}
              open={tasksOpen}
              onPress={() => setTasksOpen((prev) => !prev)}
            />

            {tasksOpen && (
              <View style={styles.accordionBody}>
                <View style={styles.stackList}>
                  {topTasks.map((task, index) => (
                    <TouchableOpacity
                      key={task.id}
                      style={[styles.taskRow, index < topTasks.length - 1 && styles.rowDivider]}
                      activeOpacity={0.82}
                      onPress={() => router.push('/(tabs)/tasks')}
                    >
                      <View
                        style={[
                          styles.priorityDot,
                          { backgroundColor: getPriorityColor(task.priority) },
                        ]}
                      />
                      <View style={styles.taskRowContent}>
                        <Text style={styles.taskTitle} numberOfLines={1}>
                          {task.title}
                        </Text>
                        <Text style={styles.taskMeta}>
                          {task.estimatedMinutes} min
                          {task.dueDate ? ` · due ${task.dueDate.slice(5).replace('-', '/')}` : ''}
                        </Text>
                      </View>
                      {task.isBossTask && (
                        <View style={styles.bossBadge}>
                          <Text style={styles.bossBadgeText}>Priority</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={styles.inlineAction}
                  activeOpacity={0.8}
                  onPress={() => router.push('/(tabs)/tasks')}
                >
                  <Text style={styles.inlineActionText}>Open Tasks</Text>
                  <Ionicons name="arrow-forward" color={Colors.accent} size={14} />
                </TouchableOpacity>
              </View>
            )}
          </Card>
        </AnimatedEntrance>

        <AnimatedEntrance delay={280}>
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionLabel}>TODAY</Text>
                <Text style={styles.calendarHeading}>Schedule</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/calendar')}>
                <Ionicons name="chevron-forward" color={Colors.textTertiary} size={16} />
              </TouchableOpacity>
            </View>

            {todayEvents.slice(0, 3).map((event, index) => (
              <TouchableOpacity
                key={event.id}
                style={[styles.eventRow, index < Math.min(todayEvents.length, 3) - 1 && styles.rowDivider]}
                activeOpacity={0.82}
                onPress={() => router.push('/(tabs)/calendar')}
              >
                <View style={[styles.eventDot, { backgroundColor: event.color }]} />
                <View style={styles.eventInfo}>
                  <Text style={styles.eventTitle}>{event.title}</Text>
                  <Text style={styles.eventTime}>
                    {event.startTime}
                    {event.endTime !== event.startTime ? ` – ${event.endTime}` : ''}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </Card>
        </AnimatedEntrance>

        <View style={{ height: 100 }} />
      </ScrollView>

      <FAB actions={fabActions} />

      <BottomSheet visible={expenseSheet} onClose={() => setExpenseSheet(false)} title="Add Expense">
        <View style={styles.sheetContent}>
          <Input label="Amount" prefix="$" keyboardType="decimal-pad" placeholder="0.00" />
          <Input
            label="Description"
            placeholder="What was it for?"
            containerStyle={{ marginTop: Spacing.lg }}
          />
          <Button
            label="Save Expense"
            onPress={() => setExpenseSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>

      <BottomSheet visible={taskSheet} onClose={() => setTaskSheet(false)} title="Add Task">
        <View style={styles.sheetContent}>
          <Input label="Task title" placeholder="What needs to be done?" />
          <Button
            label="Add Task"
            onPress={() => setTaskSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>

      <BottomSheet visible={eventSheet} onClose={() => setEventSheet(false)} title="Add Event">
        <View style={styles.sheetContent}>
          <Input label="Event title" placeholder="Name this event" />
          <Button
            label="Add Event"
            onPress={() => setEventSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>

      <BottomSheet visible={noteSheet} onClose={() => setNoteSheet(false)} title="Capture Note">
        <View style={styles.sheetContent}>
          <Input
            label="Note"
            placeholder="What's on your mind?"
            multiline
            numberOfLines={4}
            style={{ minHeight: 100, textAlignVertical: 'top' }}
          />
          <Button
            label="Save Note"
            onPress={() => setNoteSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.xl,
  },
  headerText: {
    flex: 1,
    paddingRight: Spacing.lg,
  },
  greeting: {
    ...Typography.h2,
    color: Colors.textPrimary,
  },
  date: {
    ...Typography.body,
    color: Colors.textTertiary,
    marginTop: 4,
  },
  bellBtn: {
    position: 'relative',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  heroCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.xl,
    backgroundColor: Colors.white,
    borderColor: Colors.borderLight,
    ...Shadows.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.md,
  },
  heroDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: Colors.accent,
  },
  heroLabel: {
    ...Typography.labelCaps,
    color: Colors.accent,
  },
  heroTitle: {
    ...Typography.h2,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
    maxWidth: '88%',
  },
  heroBody: {
    ...Typography.body,
    color: Colors.textSecondary,
    lineHeight: 24,
    maxWidth: '92%',
  },
  section: {
    marginBottom: Spacing.lg,
    padding: Spacing.xl,
    borderColor: Colors.borderLight,
  },
  accordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  accordionHeaderText: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    ...Typography.labelCaps,
    color: Colors.textTertiary,
    marginBottom: 6,
  },
  accordionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  accordionMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    lineHeight: 20,
  },
  chevronWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronWrapOpen: {
    backgroundColor: Colors.accentMuted,
  },
  accordionBody: {
    marginTop: Spacing.lg,
  },
  summaryChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  summaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  summaryChipDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  summaryChipText: {
    ...Typography.labelSmall,
    color: Colors.textSecondary,
  },
  stackList: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  inboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  inboxRowIcon: {
    width: 14,
    alignItems: 'center',
    paddingTop: 6,
  },
  inboxRowContent: {
    flex: 1,
  },
  inboxRowTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  inboxRowMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textTransform: 'capitalize',
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  taskRowContent: {
    flex: 1,
  },
  priorityDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  taskTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  taskMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  bossBadge: {
    backgroundColor: Colors.accentMuted,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  bossBadgeText: {
    ...Typography.labelSmall,
    color: Colors.accent,
  },
  inlineAction: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  inlineActionText: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
  },
  calendarHeading: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  eventDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  eventInfo: {
    flex: 1,
  },
  eventTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  eventTime: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  sheetContent: {
    paddingHorizontal: Spacing.xl,
  },
});

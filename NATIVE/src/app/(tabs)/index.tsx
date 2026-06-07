import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getTodayBriefing } from '@/api/intelligence';
import { GetTasksAPI, type Task } from '@/api/tasks';
import { getFromSecureStore } from '@/api/utils';
import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { Card } from '@/components/ui/Card';
import { TransactionFormSheet } from '@/components/finance/TransactionFormSheet';
import { TaskDetailSheet } from '@/components/tasks/TaskDetailSheet';
import { TaskFormSheet } from '@/components/tasks/TaskFormSheet';
import { FAB, type FABAction } from '@/components/ui/FAB';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { CALENDAR_EVENTS, INBOX_ITEMS, NOTIFICATIONS } from '@/data/mock';
import { localDateKey } from '@/lib/dateKey';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getStatusLabel(status?: 'normal' | 'heavy' | 'critical') {
  if (status === 'critical') return 'Critical load';
  if (status === 'heavy') return 'Heavy load';
  return 'In range';
}

function getPulseTitle(status?: 'normal' | 'heavy' | 'critical') {
  if (status === 'critical') return 'Protect the day. Cut the noise.';
  if (status === 'heavy') return 'Keep the day tight and deliberate.';
  return 'Clear inputs. Fewer decisions. Calm momentum.';
}

function cleanBriefingLine(line: string) {
  return line
    .replace(/^[-*+]\s*/, '')
    .replace(/^\d+\.\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '')
    .trim();
}

function getPulseLines(summary?: string | null) {
  if (!summary) {
    return ['Start with what needs your attention, then move into the next meaningful steps.'];
  }

  const lines = summary
    .split('\n')
    .map(cleanBriefingLine)
    .filter(Boolean)
    .slice(0, 3);

  if (lines.length === 0) {
    return ['Start with what needs your attention, then move into the next meaningful steps.'];
  }

  return lines;
}

function formatEventTime(startTime: string, endTime: string) {
  return startTime === endTime ? `Due ${startTime}` : `${startTime} - ${endTime}`;
}

function formatTaskDeadline(deadline?: string) {
  if (!deadline) return 'No deadline';
  const monthDay = deadline.slice(5, 10).replace('-', '/');
  const time = deadline.includes('T') ? deadline.slice(11, 16) : '';
  return time ? `${monthDay} · ${time}` : monthDay;
}

export default function HomeScreen() {
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [expenseSheet, setExpenseSheet] = useState(false);
  const [taskSheet, setTaskSheet] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const now = new Date();
  const isoToday = localDateKey(now);
  const dateLabel = `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;

  useEffect(() => {
    getFromSecureStore('userFirstName').then((name) => {
      if (name) setFirstName(name);
    });
  }, []);

  const { data: briefing, isLoading: loadingBriefing } = useQuery({
    queryKey: ['daily-briefing'],
    queryFn: getTodayBriefing,
  });

  const { data: activeTasks = [], isLoading: loadingActive } = useQuery({
    queryKey: ['tasks', 'active'],
    queryFn: () => GetTasksAPI('active'),
  });

  const { data: staleTasks = [] } = useQuery({
    queryKey: ['tasks', 'stale'],
    queryFn: () => GetTasksAPI('stale'),
  });

  const upNext = activeTasks.slice(0, 3);
  const extraCount = Math.max(activeTasks.length - upNext.length, 0);
  const unreadCount = NOTIFICATIONS.filter((notification) => !notification.isRead).length;
  const pendingCaptures = INBOX_ITEMS.filter(
    (item) => item.group === 'needs_attention' || item.group === 'follow_up'
  ).slice(0, 2);
  const todaySchedule = CALENDAR_EVENTS.filter((event) => event.date === isoToday).slice(0, 3);
  const pulseLines = useMemo(() => getPulseLines(briefing?.summary), [briefing?.summary]);

  const fabActions: FABAction[] = [
    { label: 'Add task', icon: 'checkmark-circle-outline', onPress: () => setTaskSheet(true) },
    { label: 'Add expense', icon: 'card-outline', onPress: () => setExpenseSheet(true) },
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
              <Text style={styles.greeting}>
                {getGreeting()}
                {firstName ? `, ${firstName}` : ''}
              </Text>
              <Text style={styles.date}>{dateLabel}</Text>
            </View>

            <View style={styles.headerCluster}>
              <View style={styles.streakPill}>
                <Ionicons name="flame" color={Colors.accent} size={13} />
                <Text style={styles.streakText}>5</Text>
              </View>

              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => router.push('/notifications')}
                activeOpacity={0.85}
              >
                <Ionicons name="notifications-outline" color={Colors.textSecondary} size={20} />
                {unreadCount > 0 && <View style={styles.badge} />}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => router.push('/settings')}
                activeOpacity={0.85}
              >
                <Ionicons name="settings-outline" color={Colors.textSecondary} size={20} />
              </TouchableOpacity>
            </View>
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance delay={70}>
          <Card style={styles.pulseCard}>
            <View style={styles.pulseTopRow}>
              <View style={styles.pulseIdentity}>
                <View style={styles.pulseDot} />
                <Text style={styles.pulseLabel}>PULSE</Text>
              </View>
              <Text style={styles.pulseStatus}>{getStatusLabel(briefing?.status)}</Text>
            </View>

            <Text style={styles.pulseTitle}>{getPulseTitle(briefing?.status)}</Text>

            {loadingBriefing ? (
              <ActivityIndicator color={Colors.accent} style={styles.loader} />
            ) : (
              <View style={styles.pulseBodyGroup}>
                {pulseLines.map((line) => (
                  <View key={line} style={styles.pulseLineRow}>
                    <Text style={styles.pulseArrow}>→</Text>
                    <Text style={styles.pulseBody}>{line}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </AnimatedEntrance>

        <AnimatedEntrance delay={140}>
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionLabel}>UP NEXT</Text>
                <Text style={styles.sectionTitle}>
                  {loadingActive
                    ? 'Loading...'
                    : `${activeTasks.length} task${activeTasks.length === 1 ? '' : 's'}`}
                </Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/tasks')}>
                <Ionicons name="chevron-forward" color={Colors.textTertiary} size={16} />
              </TouchableOpacity>
            </View>

            {loadingActive ? (
              <ActivityIndicator color={Colors.accent} style={styles.loader} />
            ) : upNext.length === 0 ? (
              <Text style={styles.emptyText}>No active tasks. Add one with the button below.</Text>
            ) : (
              <>
                <View style={styles.stackList}>
                  {upNext.map((task, index) => (
                    <TouchableOpacity
                      key={task.id}
                      style={[styles.taskRow, index < upNext.length - 1 && styles.rowDivider]}
                      activeOpacity={0.82}
                      onPress={() => setSelectedTask(task)}
                    >
                      <View style={[styles.contextDot, { backgroundColor: task.contextColorHex }]} />
                      <View style={styles.taskRowContent}>
                        <Text style={styles.taskTitle} numberOfLines={1}>
                          {task.title}
                        </Text>
                        <Text style={styles.taskMeta}>
                          {task.estimatedMinutes} min
                          {task.deadline ? ` · due ${task.deadline.slice(5).replace('-', '/')}` : ''}
                        </Text>
                      </View>
                      {task.villainLevel === 'boss' && (
                        <View style={styles.bossBadge}>
                          <Text style={styles.bossBadgeText}>Boss</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>

                {extraCount > 0 && (
                  <TouchableOpacity
                    style={styles.inlineAction}
                    onPress={() => router.push('/(tabs)/tasks')}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.inlineActionText}>+{extraCount} more in Tasks</Text>
                    <Ionicons name="arrow-forward" color={Colors.accent} size={14} />
                  </TouchableOpacity>
                )}
              </>
            )}
          </Card>
        </AnimatedEntrance>

        <AnimatedEntrance delay={210}>
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionLabel}>TODAY&apos;S SCHEDULE</Text>
                <Text style={styles.sectionTitle}>
                  {todaySchedule.length === 0
                    ? 'Open day'
                    : `${todaySchedule.length} event${todaySchedule.length === 1 ? '' : 's'}`}
                </Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/calendar')}>
                <Ionicons name="chevron-forward" color={Colors.textTertiary} size={16} />
              </TouchableOpacity>
            </View>

            {todaySchedule.length === 0 ? (
              <Text style={styles.emptyText}>No events on the calendar yet.</Text>
            ) : (
              <View style={styles.stackList}>
                {todaySchedule.map((event, index) => (
                  <TouchableOpacity
                    key={event.id}
                    style={[styles.scheduleRow, index < todaySchedule.length - 1 && styles.rowDivider]}
                    activeOpacity={0.82}
                    onPress={() => router.push('/(tabs)/calendar')}
                  >
                    <View style={[styles.scheduleDot, { backgroundColor: event.color }]} />
                    <View style={styles.taskRowContent}>
                      <Text style={styles.taskTitle} numberOfLines={1}>
                        {event.title}
                      </Text>
                      <Text style={styles.taskMeta}>
                        {formatEventTime(event.startTime, event.endTime)}
                        {event.location ? ` · ${event.location}` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </Card>
        </AnimatedEntrance>

        {staleTasks.length > 0 && (
          <AnimatedEntrance delay={280}>
            <TouchableOpacity
              style={styles.staleNudge}
              onPress={() => router.push('/(tabs)/tasks')}
              activeOpacity={0.82}
            >
              <Ionicons name="time-outline" color={Colors.warning} size={16} />
              <Text style={styles.staleNudgeText}>
                {staleTasks.length} stale task{staleTasks.length === 1 ? '' : 's'} need a decision
              </Text>
              <Ionicons name="chevron-forward" color={Colors.textTertiary} size={14} />
            </TouchableOpacity>
          </AnimatedEntrance>
        )}

        {pendingCaptures.length > 0 && (
          <AnimatedEntrance delay={350}>
            <TouchableOpacity
              style={styles.captureCard}
              onPress={() => router.push('/notifications')}
              activeOpacity={0.82}
            >
              <View style={styles.captureHeader}>
                <View>
                  <Text style={styles.sectionLabel}>PENDING CAPTURES</Text>
                  <Text style={styles.sectionTitle}>
                    Review {pendingCaptures.length} capture{pendingCaptures.length === 1 ? '' : 's'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" color={Colors.textTertiary} size={16} />
              </View>

              {pendingCaptures.map((item) => (
                <Text key={item.id} style={styles.captureLine} numberOfLines={1}>
                  {item.title}
                </Text>
              ))}
            </TouchableOpacity>
          </AnimatedEntrance>
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <FAB actions={fabActions} />

      <TaskFormSheet visible={taskSheet} onClose={() => setTaskSheet(false)} />

      <TransactionFormSheet visible={expenseSheet} onClose={() => setExpenseSheet(false)} />

      <TaskDetailSheet
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        extraActionLabel="Open Full Task List"
        onExtraAction={() => {
          setSelectedTask(null);
          router.push('/(tabs)/tasks');
        }}
      />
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
    gap: Spacing.md,
  },
  headerText: {
    flex: 1,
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
  headerCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accentMuted,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  streakText: {
    ...Typography.labelSmall,
    color: Colors.accent,
  },
  iconButton: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: Colors.accent,
  },
  pulseCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.xl,
    backgroundColor: Colors.white,
    borderColor: Colors.borderLight,
    ...Shadows.md,
  },
  pulseTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  pulseIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: Colors.accent,
  },
  pulseLabel: {
    ...Typography.labelCaps,
    color: Colors.accent,
  },
  pulseStatus: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
  },
  pulseTitle: {
    ...Typography.h2,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
    maxWidth: '92%',
  },
  pulseBodyGroup: {
    gap: Spacing.sm,
  },
  pulseLineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  pulseArrow: {
    ...Typography.bodyMedium,
    color: Colors.accent,
    marginTop: 1,
  },
  pulseBody: {
    ...Typography.body,
    color: Colors.textSecondary,
    flex: 1,
    lineHeight: 23,
  },
  section: {
    marginBottom: Spacing.lg,
    padding: Spacing.xl,
    borderColor: Colors.borderLight,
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
    marginBottom: 4,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  loader: {
    marginVertical: Spacing.lg,
  },
  emptyText: {
    ...Typography.body,
    color: Colors.textTertiary,
    textAlign: 'center',
    paddingVertical: Spacing.lg,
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
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  contextDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  scheduleDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  taskRowContent: {
    flex: 1,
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
  staleNudge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
  },
  staleNudgeText: {
    ...Typography.bodySmallMedium,
    color: Colors.warning,
    flex: 1,
  },
  captureCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.xl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
  },
  captureHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  captureLine: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  bottomSpacer: {
    height: 100,
  },
});

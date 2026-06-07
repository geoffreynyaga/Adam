import * as Haptics from 'expo-haptics';

import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { TaskDetailSheet } from '@/components/tasks/TaskDetailSheet';
import { TaskFormSheet } from '@/components/tasks/TaskFormSheet';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { GetTasksAPI, type Task, UpdateTaskAPI } from '@/api/tasks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { refreshTodayTasksWidget } from '@/features/widgets/TodayTasksWidgetSync';
import { localDateKey } from '@/lib/dateKey';

function isSameDate(dateTime: string | undefined, isoDate: string) {
  return !!dateTime && dateTime.slice(0, 10) === isoDate;
}

function formatDeadline(deadline?: string) {
  if (!deadline) return 'No deadline';
  const monthDay = deadline.slice(5, 10).replace('-', '/');
  const time = deadline.includes('T') ? deadline.slice(11, 16) : '';
  return time ? `${monthDay} · ${time}` : monthDay;
}

function getPriorityTone(priority: Task['priority']) {
  if (priority <= 2) return Colors.priorityHigh;
  if (priority === 3) return Colors.priorityMedium;
  return Colors.priorityLow;
}

function sortByDeadline(tasks: Task[]) {
  return [...tasks].sort((a, b) => {
    if (!a.deadline && !b.deadline) return a.priority - b.priority;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return a.deadline.localeCompare(b.deadline) || a.priority - b.priority;
  });
}

function TaskRow({
  task,
  onOpen,
  onComplete,
  disabled = false,
}: {
  task: Task;
  onOpen: (task: Task) => void;
  onComplete: (task: Task) => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={styles.taskRow}
      activeOpacity={0.84}
      onPress={() => onOpen(task)}
    >
      <TouchableOpacity
        style={styles.completeButton}
        onPress={() => onComplete(task)}
        disabled={disabled}
        activeOpacity={0.82}
      >
        <View style={[styles.taskDot, { backgroundColor: task.contextColorHex }]} />
      </TouchableOpacity>

      <View style={styles.taskMain}>
        <Text style={styles.taskTitle} numberOfLines={2}>
          {task.title}
        </Text>
        <View style={styles.taskMetaRow}>
          <Text style={styles.taskMeta}>{task.estimatedMinutes || 0} min</Text>
          <Text style={styles.taskMeta}>·</Text>
          <Text style={styles.taskMeta}>{formatDeadline(task.deadline)}</Text>
          {task.project?.title ? (
            <>
              <Text style={styles.taskMeta}>·</Text>
              <Text style={styles.taskMeta} numberOfLines={1}>
                {task.project.title}
              </Text>
            </>
          ) : null}
        </View>
      </View>

      <View style={styles.rowRight}>
        {task.villainLevel === 'boss' && (
          <View style={styles.bossBadge}>
            <Text style={styles.bossBadgeText}>Boss</Text>
          </View>
        )}
        <View style={[styles.priorityChip, { backgroundColor: `${getPriorityTone(task.priority)}18` }]}>
          <Text style={[styles.priorityText, { color: getPriorityTone(task.priority) }]}>
            P{task.priority}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function UpcomingTable({
  tasks,
  onOpen,
  onComplete,
  disabled = false,
  stale = false,
}: {
  tasks: Task[];
  onOpen: (task: Task) => void;
  onComplete: (task: Task) => void;
  disabled?: boolean;
  stale?: boolean;
}) {
  return (
    <View style={styles.tableWrap}>
      <View style={styles.tableHead}>
        <Text style={[styles.tableHeadText, styles.taskColumn]}>Task</Text>
        <Text style={styles.tableHeadText}>Due</Text>
        <Text style={styles.tableHeadText}>Mins</Text>
        <Text style={styles.tableHeadText}>State</Text>
      </View>
      {tasks.map((task, index) => (
        <TouchableOpacity
          key={task.id}
          style={[
            styles.tableRow,
            stale ? styles.tableRowStale : undefined,
            index < tasks.length - 1 && styles.rowDivider,
          ]}
          activeOpacity={0.82}
          onPress={() => onOpen(task)}
        >
          <TouchableOpacity
            style={styles.tableCheck}
            onPress={() => onComplete(task)}
            disabled={disabled}
            activeOpacity={0.82}
          >
            <View style={[styles.taskDot, { backgroundColor: task.contextColorHex }]} />
          </TouchableOpacity>
          <Text style={[styles.tableTaskText, styles.taskColumn]} numberOfLines={1}>
            {task.title}
          </Text>
          <Text style={styles.tableBodyText}>
            {task.deadline ? task.deadline.slice(5, 10).replace('-', '/') : 'Later'}
          </Text>
          <Text style={styles.tableBodyText}>{task.estimatedMinutes || 0}</Text>
          <View style={styles.tableStateCell}>
            <View
              style={[
                styles.stateBadge,
                stale ? styles.stateBadgeStale : styles.stateBadgeUpcoming,
              ]}
            >
              <Text
                style={[
                  styles.stateBadgeText,
                  stale ? styles.stateBadgeTextStale : styles.stateBadgeTextUpcoming,
                ]}
              >
                {stale ? 'Stale' : task.villainLevel === 'boss' ? 'Boss' : 'Queued'}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function AnimatedCompletedRow({
  task,
  animateIn,
}: {
  task: Task;
  animateIn: boolean;
}) {
  const checkOpacity = useRef(new Animated.Value(animateIn ? 0 : 1)).current;
  const strikeProgress = useRef(new Animated.Value(animateIn ? 0 : 1)).current;

  useEffect(() => {
    if (!animateIn) return;
    Animated.sequence([
      Animated.timing(strikeProgress, {
        toValue: 1,
        duration: 220,
        useNativeDriver: false,
      }),
      Animated.timing(checkOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  }, [animateIn, checkOpacity, strikeProgress]);

  const strikeWidth = strikeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.completedRow}>
      <Animated.View style={[styles.completedCheck, { opacity: checkOpacity }]}>
        <Ionicons name="checkmark" color={Colors.success} size={15} />
      </Animated.View>
      <View style={styles.completedTextWrap}>
        <Text style={styles.completedTitle} numberOfLines={1}>
          {task.title}
        </Text>
        <Animated.View style={[styles.completedStrike, { width: strikeWidth }]} />
      </View>
      <Text style={styles.completedMeta}>{task.completedAt?.slice(11, 16) ?? 'Done'}</Text>
    </View>
  );
}

export default function TasksScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [addSheet, setAddSheet] = useState(false);
  const [detailSheet, setDetailSheet] = useState<Task | null>(null);
  const [recentlyCompletedId, setRecentlyCompletedId] = useState<string | null>(null);

  const isoToday = localDateKey();

  const { data: activeTasks = [], isLoading: loadingActive } = useQuery({
    queryKey: ['tasks', 'active'],
    queryFn: () => GetTasksAPI('active'),
  });

  const { data: staleTasks = [] } = useQuery({
    queryKey: ['tasks', 'stale'],
    queryFn: () => GetTasksAPI('stale'),
  });

  const { data: completedTasks = [], isLoading: loadingCompleted } = useQuery({
    queryKey: ['tasks', 'completed'],
    queryFn: () => GetTasksAPI('completed'),
  });

  const todayTasks = useMemo(
    () => sortByDeadline(activeTasks.filter((task) => isSameDate(task.deadline, isoToday))),
    [activeTasks, isoToday]
  );

  const upcomingTasks = useMemo(
    () => sortByDeadline(activeTasks.filter((task) => !isSameDate(task.deadline, isoToday))),
    [activeTasks, isoToday]
  );

  const completionMutation = useMutation({
    mutationFn: (task: Task) => UpdateTaskAPI(task.id, { status: 'completed' }),
    onSuccess: async (updatedTask) => {
      setRecentlyCompletedId(updatedTask.id);
      setDetailSheet(null);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'completed'] });
      void refreshTodayTasksWidget().catch(() => {});
      setTimeout(() => setRecentlyCompletedId((current) => (current === updatedTask.id ? null : current)), 1400);
    },
  });

  const remainingToday = todayTasks.length + staleTasks.length;

  function openTask(task: Task) {
    setDetailSheet(task);
  }

  function completeTask(task: Task) {
    if (completionMutation.isPending) return;
    completionMutation.mutate(task);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View>
              <Text style={styles.screenTitle}>Tasks</Text>
              <Text style={styles.screenSub}>
                {remainingToday} item{remainingToday === 1 ? '' : 's'} need attention
              </Text>
            </View>
          </View>
        </AnimatedEntrance>

        {staleTasks.length > 0 && (
          <AnimatedEntrance delay={70}>
            <View style={styles.section}>
              <SectionHeader title="STALE FIRST" />
              <Text style={styles.sectionNote}>
                Clear these before you trust the rest of the list.
              </Text>
              <UpcomingTable
                tasks={staleTasks}
                onOpen={openTask}
                onComplete={completeTask}
                disabled={completionMutation.isPending}
                stale
              />
            </View>
          </AnimatedEntrance>
        )}

        <AnimatedEntrance delay={140}>
          <View style={styles.section}>
            <SectionHeader title="TODAY" />
            {loadingActive ? (
              <Text style={styles.emptyText}>Loading today&apos;s work…</Text>
            ) : todayTasks.length === 0 ? (
              <Text style={styles.emptyText}>Nothing due today. Keep the slate clean.</Text>
            ) : (
              <View style={styles.stackList}>
                {todayTasks.map((task, index) => (
                  <View key={task.id}>
                    <TaskRow
                      task={task}
                      onOpen={openTask}
                      onComplete={completeTask}
                      disabled={completionMutation.isPending}
                    />
                    {index < todayTasks.length - 1 && <View style={styles.rowDivider} />}
                  </View>
                ))}
              </View>
            )}
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance delay={210}>
          <View style={styles.section}>
            <SectionHeader title="UPCOMING" />
            {loadingActive ? (
              <Text style={styles.emptyText}>Loading upcoming work…</Text>
            ) : upcomingTasks.length === 0 ? (
              <Text style={styles.emptyText}>No upcoming tasks queued.</Text>
            ) : (
              <UpcomingTable
                tasks={upcomingTasks}
                onOpen={openTask}
                onComplete={completeTask}
                disabled={completionMutation.isPending}
              />
            )}
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance delay={280}>
          <View style={styles.section}>
            <SectionHeader title="COMPLETED" />
            {loadingCompleted ? (
              <Text style={styles.emptyText}>Loading completed work…</Text>
            ) : completedTasks.length === 0 ? (
              <Text style={styles.emptyText}>Nothing completed yet today.</Text>
            ) : (
              <View style={styles.completedList}>
                {completedTasks.map((task) => (
                  <AnimatedCompletedRow
                    key={task.id}
                    task={task}
                    animateIn={task.id === recentlyCompletedId}
                  />
                ))}
              </View>
            )}
          </View>
        </AnimatedEntrance>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <TouchableOpacity
        style={[styles.floatingAddBtn, { bottom: insets.bottom + Spacing.xl }]}
        onPress={() => setAddSheet(true)}
        activeOpacity={0.9}
      >
        <Ionicons name="add" color={Colors.white} size={24} />
      </TouchableOpacity>

      <TaskFormSheet visible={addSheet} onClose={() => setAddSheet(false)} />

      <TaskDetailSheet task={detailSheet} onClose={() => setDetailSheet(null)} />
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
    marginBottom: Spacing.lg,
  },
  screenTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  screenSub: {
    ...Typography.body,
    color: Colors.textTertiary,
    marginTop: 4,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionNote: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginBottom: Spacing.sm,
  },
  stackList: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
    backgroundColor: Colors.white,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    backgroundColor: Colors.white,
  },
  completeButton: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  taskMain: {
    flex: 1,
  },
  taskTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  taskMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  taskMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 6,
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
  priorityChip: {
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  priorityText: {
    ...Typography.labelSmall,
  },
  tableWrap: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
    backgroundColor: Colors.white,
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surfaceElevated,
  },
  tableHeadText: {
    ...Typography.labelCaps,
    color: Colors.textTertiary,
    flex: 0.7,
  },
  taskColumn: {
    flex: 1.8,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    gap: Spacing.sm,
  },
  tableRowStale: {
    backgroundColor: Colors.warningLight,
  },
  tableCheck: {
    width: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableTaskText: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
  tableBodyText: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    flex: 0.7,
  },
  tableStateCell: {
    flex: 0.9,
    alignItems: 'flex-start',
  },
  stateBadge: {
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  stateBadgeUpcoming: {
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  stateBadgeStale: {
    borderColor: '#F2C078',
    backgroundColor: '#FFF7E8',
  },
  stateBadgeText: {
    ...Typography.labelSmall,
  },
  stateBadgeTextUpcoming: {
    color: Colors.textSecondary,
  },
  stateBadgeTextStale: {
    color: Colors.warning,
  },
  completedList: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    overflow: 'hidden',
  },
  completedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  completedCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.successLight,
  },
  completedTextWrap: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  completedTitle: {
    ...Typography.body,
    color: Colors.textTertiary,
  },
  completedStrike: {
    position: 'absolute',
    left: 0,
    top: '50%',
    height: 1.5,
    backgroundColor: Colors.textTertiary,
  },
  completedMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  emptyText: {
    ...Typography.body,
    color: Colors.textTertiary,
    textAlign: 'center',
    paddingVertical: Spacing.lg,
    backgroundColor: Colors.white,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  floatingAddBtn: {
    position: 'absolute',
    right: Spacing.screen,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomSpacer: {
    height: 120,
  },
});

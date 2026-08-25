import * as Haptics from 'expo-haptics';

import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { CaptureBar } from '@/components/capture/CaptureBar';
import { CaptureOutboxCard } from '@/components/capture/CaptureOutboxCard';
import { TaskDetailSheet } from '@/components/tasks/TaskDetailSheet';
import { TaskFormSheet } from '@/components/tasks/TaskFormSheet';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useVoiceContext } from '@/features/voice/VoiceContext';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { GetProjectsAPI, GetTasksAPI, type Task, UpdateTaskAPI } from '@/api/tasks';
import { GetContactsAPI } from '@/api/people';
import { processTextCapture } from '@/api/capture';
import { buildMentionOptions, buildProjectCommands } from '@/lib/captureSources';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { refreshTodayTasksWidget } from '@/features/widgets/TodayTasksWidgetSync';
import { localDateKey } from '@/lib/dateKey';
import {
  CaptureOutboxItem,
  loadCaptureOutbox,
  makeCaptureOutboxId,
  saveCaptureOutbox,
} from '@/lib/captureOutbox';

interface TaskCaptureOutboxPayload {
  raw: string;
  jobContext: string | null;
}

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

// Academic Chaos tier labels, mirrors ui/src/lib/taskThemes.ts
const PRIORITY_LABELS: Record<number, string> = {
  1: 'Einstein',
  2: 'Professor',
  3: 'Masters',
  4: 'Undergrad',
  5: 'Kindergarten',
};

function getPriorityLabel(priority: Task['priority']) {
  return PRIORITY_LABELS[priority] ?? `P${priority}`;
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
  stale = false,
}: {
  task: Task;
  onOpen: (task: Task) => void;
  onComplete: (task: Task) => void;
  disabled?: boolean;
  stale?: boolean;
}) {
  return (
    <TouchableOpacity
      style={styles.taskRow}
      activeOpacity={0.84}
      onPress={() => onOpen(task)}
    >
      <View style={styles.taskMain}>
        <Text style={styles.taskTitle} numberOfLines={2}>
          {task.title}
        </Text>
        <View style={styles.taskMetaRow}>
          <Text style={styles.taskMeta}>{task.estimatedMinutes || 0} min</Text>
          <Text style={styles.taskMeta}>·</Text>
          <Text style={styles.taskMeta}>{formatDeadline(task.deadline)}</Text>
        </View>
        {task.project?.title ? (
          <View style={styles.taskProjectRow}>
            <Text style={styles.taskProjectArrow}>↳</Text>
            <Text style={styles.taskProjectText} numberOfLines={1}>
              {task.project.title}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.rowRight}>
        {stale && (
          <View style={styles.staleChip}>
            <Text style={styles.staleChipText}>Stale</Text>
          </View>
        )}
        {task.villainLevel === 'boss' && (
          <View style={styles.bossBadge}>
            <Text style={styles.bossBadgeText}>Boss</Text>
          </View>
        )}
        <View style={[styles.priorityChip, { backgroundColor: `${getPriorityTone(task.priority)}18` }]}>
          <Text style={[styles.priorityText, { color: getPriorityTone(task.priority) }]}>
            {getPriorityLabel(task.priority)}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function TaskStack({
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
    <View style={styles.stackList}>
      {tasks.map((task, index) => (
        <View key={task.id}>
          <TaskRow
            task={task}
            onOpen={onOpen}
            onComplete={onComplete}
            disabled={disabled}
            stale={stale}
          />
          {index < tasks.length - 1 && <View style={styles.rowDivider} />}
        </View>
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
  const queryClient = useQueryClient();
  const { openVoice } = useVoiceContext();
  const [addSheet, setAddSheet] = useState(false);
  const [detailSheet, setDetailSheet] = useState<Task | null>(null);
  const [recentlyCompletedId, setRecentlyCompletedId] = useState<string | null>(null);
  const [captureOutbox, setCaptureOutbox] = useState<
    CaptureOutboxItem<TaskCaptureOutboxPayload>[]
  >([]);
  const captureOutboxRef = useRef(captureOutbox);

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

  const { data: contacts = [] } = useQuery({ queryKey: ['contacts'], queryFn: GetContactsAPI });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: GetProjectsAPI });

  const mentions = useMemo(() => buildMentionOptions(contacts), [contacts]);
  const commands = useMemo(() => buildProjectCommands(projects), [projects]);

  useEffect(() => {
    loadCaptureOutbox<TaskCaptureOutboxPayload>('taskCaptureOutbox').then((items) => {
      captureOutboxRef.current = items;
      setCaptureOutbox(items);
    });
  }, []);

  async function updateCaptureOutbox(items: CaptureOutboxItem<TaskCaptureOutboxPayload>[]) {
    captureOutboxRef.current = items;
    setCaptureOutbox(items);
    await saveCaptureOutbox('taskCaptureOutbox', items);
  }

  async function runCaptureOutboxItem(item: CaptureOutboxItem<TaskCaptureOutboxPayload>) {
    await updateCaptureOutbox(
      captureOutboxRef.current.map((existing) =>
        existing.id === item.id ? { ...existing, status: 'processing', error: undefined } : existing,
      ),
    );
    try {
      await processTextCapture(item.payload.raw, item.payload.jobContext);
      await updateCaptureOutbox(captureOutboxRef.current.filter((existing) => existing.id !== item.id));
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void refreshTodayTasksWidget().catch(() => {});
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not capture task.';
      await updateCaptureOutbox(
        captureOutboxRef.current.map((existing) =>
          existing.id === item.id ? { ...existing, status: 'failed', error: message } : existing,
        ),
      );
    }
  }

  async function handleCapture(raw: string, jobContext: string | null) {
    const item: CaptureOutboxItem<TaskCaptureOutboxPayload> = {
      id: makeCaptureOutboxId(),
      raw,
      payload: { raw, jobContext },
      status: 'processing',
      createdAt: new Date().toISOString(),
    };
    await updateCaptureOutbox([...captureOutboxRef.current, item]);
    void runCaptureOutboxItem(item);
  }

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
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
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
              <TaskStack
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
              <TaskStack
                tasks={todayTasks}
                onOpen={openTask}
                onComplete={completeTask}
                disabled={completionMutation.isPending}
              />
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
              <TaskStack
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

        <CaptureOutboxCard
          items={captureOutbox}
          label="Task capture"
          onRetry={(item) => void runCaptureOutboxItem(item)}
          onDismiss={(id) =>
            void updateCaptureOutbox(captureOutboxRef.current.filter((item) => item.id !== id))
          }
        />
        <CaptureBar
          placeholder="Capture a task. Use @people or /projects."
          mentions={mentions}
          commands={commands}
          emptyCommandHint="No projects yet — create one from Tasks."
          onSend={handleCapture}
          onVoice={openVoice}
          onManual={() => setAddSheet(true)}
        />
      </KeyboardAvoidingView>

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
  flex: {
    flex: 1,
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
  taskProjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  taskProjectArrow: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  taskProjectText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    flex: 1,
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
  staleChip: {
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#F2C078',
  },
  staleChipText: {
    ...Typography.labelSmall,
    color: Colors.warning,
  },
  priorityChip: {
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  priorityText: {
    ...Typography.labelSmall,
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
  bottomSpacer: {
    height: Spacing.lg,
  },
});

import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import React, { useState } from 'react';
import { TASKS, Task } from '@/data/mock';

import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Tag } from '@/components/ui/Tag';

function PriorityIndicator({ priority }: { priority: Task['priority'] }) {
  const colors = {
    high: Colors.priorityHigh,
    medium: Colors.priorityMedium,
    low: Colors.priorityLow,
  };
  return <View style={[styles.priorityDot, { backgroundColor: colors[priority] }]} />;
}

function TaskCard({
  task,
  onPress,
  boss = false,
}: {
  task: Task;
  onPress?: () => void;
  boss?: boolean;
}) {
  return (
    <Card
      style={boss ? { ...styles.taskCard, ...styles.bossCard } : styles.taskCard}
      onPress={onPress}
      elevated={boss}
    >
      <View style={styles.taskCardContent}>
        <View style={styles.taskCardHeader}>
          <View style={styles.titleRow}>
            <PriorityIndicator priority={task.priority} />
            <Text style={[styles.taskCardTitle, boss && styles.bossTitle]} numberOfLines={2}>
              {task.title}
            </Text>
          </View>
          {boss && (
            <View style={styles.bossTag}>
              <Ionicons name="flash" color={Colors.accent} size={11} />
              <Text style={styles.bossTagText}>Boss</Text>
            </View>
          )}
        </View>

        {task.description && (
          <Text style={styles.taskDesc} numberOfLines={2}>
            {task.description}
          </Text>
        )}

        {task.progress > 0 && (
          <ProgressBar
            progress={task.progress}
            height={3}
            style={{ marginTop: Spacing.sm, marginBottom: Spacing.xs }}
          />
        )}

        <View style={styles.taskCardMeta}>
          <View style={styles.taskMetaLeft}>
            {task.estimatedMinutes > 0 && (
              <View style={styles.timeChip}>
                <Ionicons name="time-outline" color={Colors.textTertiary} size={11} />
                <Text style={styles.timeText}>{task.estimatedMinutes}m</Text>
              </View>
            )}
            {task.dueDate && (
              <Text style={styles.dueText}>Due {task.dueDate.slice(5).replace('-', '/')}</Text>
            )}
          </View>
          <View style={styles.taskTags}>
            {task.tags.slice(0, 2).map((tag) => (
              <Tag key={tag} label={tag} />
            ))}
          </View>
        </View>
      </View>
    </Card>
  );
}

export default function TasksScreen() {
  const insets = useSafeAreaInsets();
  const [addSheet, setAddSheet] = useState(false);
  const [detailSheet, setDetailSheet] = useState<Task | null>(null);

  const bossTask = TASKS.find((t) => t.isBossTask && t.status !== 'completed');
  const todayTasks = TASKS.filter(
    (t) => t.dueDate === '2026-04-23' && t.status !== 'completed' && !t.isBossTask
  );
  const upcomingTasks = TASKS.filter(
    (t) =>
      t.dueDate > '2026-04-23' && t.status !== 'completed' && t.status !== 'stale'
  );
  const staleTasks = TASKS.filter((t) => t.status === 'stale');
  const completedTasks = TASKS.filter((t) => t.status === 'completed');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View>
              <Text style={styles.screenTitle}>Tasks</Text>
              <Text style={styles.screenSub}>
                {todayTasks.length + (bossTask ? 1 : 0)} remaining today
              </Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity style={styles.iconBtn}>
                <Ionicons name="filter-outline" color={Colors.textSecondary} size={18} />
              </TouchableOpacity>
            </View>
          </View>
        </AnimatedEntrance>

        {/* Boss Task */}
        {bossTask && (
          <AnimatedEntrance delay={80}>
            <View style={styles.bossSection}>
              <View style={styles.bossSectionHeader}>
                <Text style={styles.bossSectionLabel}>ATTACK THIS VILLAIN</Text>
                <Text style={styles.bossSectionSub}>Your main challenge today</Text>
              </View>
              <TaskCard
                task={bossTask}
                boss
                onPress={() => setDetailSheet(bossTask)}
              />
              <TouchableOpacity style={styles.focusBtn}>
                <Ionicons name="flash" color={Colors.white} size={16} />
                <Text style={styles.focusBtnText}>Enter Focus Mode</Text>
              </TouchableOpacity>
            </View>
          </AnimatedEntrance>
        )}

        {/* Today */}
        {todayTasks.length > 0 && (
          <AnimatedEntrance delay={160}>
            <View style={styles.taskSection}>
              <SectionHeader title="TODAY" />
              {todayTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onPress={() => setDetailSheet(task)}
                />
              ))}
            </View>
          </AnimatedEntrance>
        )}

        {/* Upcoming */}
        {upcomingTasks.length > 0 && (
          <AnimatedEntrance delay={220}>
            <View style={styles.taskSection}>
              <SectionHeader title="UPCOMING" />
              {upcomingTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onPress={() => setDetailSheet(task)}
                />
              ))}
            </View>
          </AnimatedEntrance>
        )}

        {/* Stale */}
        {staleTasks.length > 0 && (
          <AnimatedEntrance delay={280}>
            <View style={styles.taskSection}>
              <SectionHeader
                title="STALE"
                actionLabel="Clear all"
                onAction={() => {}}
              />
              <Text style={styles.staleNote}>
                These have been waiting a while. Revisit or let them go.
              </Text>
              {staleTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onPress={() => setDetailSheet(task)}
                />
              ))}
            </View>
          </AnimatedEntrance>
        )}

        {/* Completed */}
        {completedTasks.length > 0 && (
          <AnimatedEntrance delay={340}>
            <View style={styles.taskSection}>
              <SectionHeader title="COMPLETED" />
              {completedTasks.map((task) => (
                <View key={task.id} style={styles.completedRow}>
                  <View style={styles.completedCheck}>
                    <Text style={styles.checkMark}>✓</Text>
                  </View>
                  <Text style={styles.completedTitle}>{task.title}</Text>
                </View>
              ))}
            </View>
          </AnimatedEntrance>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      <TouchableOpacity
        style={[styles.floatingAddBtn, { bottom: insets.bottom + Spacing.xl }]}
        onPress={() => setAddSheet(true)}
        activeOpacity={0.9}
      >
        <Ionicons name="add" color={Colors.white} size={24} />
      </TouchableOpacity>

      {/* Add Task Sheet */}
      <BottomSheet
        visible={addSheet}
        onClose={() => setAddSheet(false)}
        title="New Task"
      >
        <View style={styles.sheetContent}>
          <Input label="Task title" placeholder="What needs to be done?" />
          <Input
            label="Description"
            placeholder="More detail (optional)"
            multiline
            numberOfLines={3}
            containerStyle={{ marginTop: Spacing.lg }}
            style={{ minHeight: 80, textAlignVertical: 'top' }}
          />
          <Input
            label="Due date"
            placeholder="When is this due?"
            containerStyle={{ marginTop: Spacing.lg }}
          />
          <Input
            label="Estimated time"
            placeholder="e.g. 30 min"
            containerStyle={{ marginTop: Spacing.lg }}
          />
          <Button
            label="Add Task"
            onPress={() => setAddSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>

      {/* Task Detail Sheet */}
      {detailSheet && (
        <BottomSheet
          visible={!!detailSheet}
          onClose={() => setDetailSheet(null)}
          title={detailSheet.isBossTask ? 'Boss Task' : 'Task'}
        >
          <View style={styles.sheetContent}>
            <Text style={styles.detailTitle}>{detailSheet.title}</Text>
            {detailSheet.description && (
              <Text style={styles.detailDesc}>{detailSheet.description}</Text>
            )}
            <View style={styles.detailMeta}>
              <View style={styles.detailMetaItem}>
                <Text style={styles.detailMetaLabel}>Priority</Text>
                <Text style={styles.detailMetaValue}>
                  {detailSheet.priority.charAt(0).toUpperCase() + detailSheet.priority.slice(1)}
                </Text>
              </View>
              <View style={styles.detailMetaItem}>
                <Text style={styles.detailMetaLabel}>Due</Text>
                <Text style={styles.detailMetaValue}>{detailSheet.dueDate}</Text>
              </View>
              <View style={styles.detailMetaItem}>
                <Text style={styles.detailMetaLabel}>Est. time</Text>
                <Text style={styles.detailMetaValue}>{detailSheet.estimatedMinutes}m</Text>
              </View>
            </View>
            {detailSheet.progress > 0 && (
              <View style={{ marginTop: Spacing.lg }}>
                <Text style={styles.detailMetaLabel}>Progress</Text>
                <ProgressBar
                  progress={detailSheet.progress}
                  style={{ marginTop: Spacing.sm }}
                />
                <Text style={[styles.detailMetaValue, { marginTop: 6 }]}>
                  {Math.round(detailSheet.progress * 100)}%
                </Text>
              </View>
            )}
            <View style={styles.detailActions}>
              {detailSheet.isBossTask && (
                <Button
                  label="Enter Focus Mode"
                  onPress={() => setDetailSheet(null)}
                  fullWidth
                  style={{ marginBottom: Spacing.md }}
                />
              )}
              <Button
                label="Mark Complete"
                onPress={() => setDetailSheet(null)}
                variant="secondary"
                fullWidth
              />
            </View>
          </View>
        </BottomSheet>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  scroll: { flex: 1 },
  content: { paddingHorizontal: Spacing.screen, paddingTop: Spacing.lg },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.xxl,
  },
  screenTitle: { ...Typography.h1, color: Colors.textPrimary },
  screenSub: { ...Typography.body, color: Colors.textTertiary, marginTop: 4 },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Boss Section
  bossSection: {
    marginBottom: Spacing.xxxl,
  },
  bossSectionHeader: {
    marginBottom: Spacing.md,
  },
  bossSectionLabel: {
    ...Typography.labelCaps,
    color: Colors.accent,
  },
  bossSectionSub: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  focusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.accent,
    borderRadius: Radius.full,
    paddingVertical: Spacing.md,
    marginTop: Spacing.md,
    ...Shadows.accent,
  },
  focusBtnText: {
    ...Typography.bodyMedium,
    color: Colors.white,
    fontFamily: 'Inter-SemiBold',
  },

  taskSection: {
    marginBottom: Spacing.xxl,
  },

  // Task Card
  taskCard: {
    marginBottom: Spacing.md,
    padding: 0,
  },
  bossCard: {
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  priorityDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    marginTop: 6,
  },
  taskCardContent: {
    padding: Spacing.lg,
  },
  taskCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: 4,
  },
  taskCardTitle: {
    flex: 1,
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  bossTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 16,
  },
  bossTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.white,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  bossTagText: {
    ...Typography.labelSmall,
    color: Colors.accent,
  },
  taskDesc: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginBottom: Spacing.sm,
  },
  taskCardMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  taskMetaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timeText: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
  },
  dueText: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
  },
  taskTags: {
    flexDirection: 'row',
    gap: 4,
  },

  // Stale
  staleNote: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginBottom: Spacing.md,
    fontStyle: 'italic',
  },

  // Completed
  completedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  completedCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.successLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 11,
    color: Colors.success,
  },
  completedTitle: {
    ...Typography.body,
    color: Colors.textTertiary,
    textDecorationLine: 'line-through',
    flex: 1,
  },

  // Sheet
  sheetContent: { paddingHorizontal: Spacing.xl },
  detailTitle: { ...Typography.h3, color: Colors.textPrimary, marginBottom: Spacing.sm },
  detailDesc: { ...Typography.body, color: Colors.textSecondary, marginBottom: Spacing.lg },
  detailMeta: {
    flexDirection: 'row',
    gap: Spacing.xxl,
    marginBottom: Spacing.lg,
  },
  detailMetaItem: { gap: 4 },
  detailMetaLabel: { ...Typography.label, color: Colors.textTertiary },
  detailMetaValue: { ...Typography.bodyMedium, color: Colors.textPrimary },
  detailActions: { marginTop: Spacing.xxl },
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

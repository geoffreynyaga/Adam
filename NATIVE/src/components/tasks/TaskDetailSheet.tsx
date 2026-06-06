import * as Haptics from 'expo-haptics';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { GetContactsAPI, type Contact } from '@/api/people';
import {
  BringBackNowAPI,
  DeferUntilAPI,
  SnoozeUntilTomorrowAPI,
  UpdateTaskAPI,
  type Task,
} from '@/api/tasks';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { getDeferPresets, pickedDateToIso } from '@/lib/deferDates';
import { refreshTodayTasksWidget } from '@/features/widgets/TodayTasksWidgetSync';

interface TaskDetailSheetProps {
  task: Task | null;
  onClose: () => void;
  extraActionLabel?: string;
  onExtraAction?: () => void;
}

function formatTaskDeadline(deadline?: string) {
  if (!deadline) return 'No deadline';
  const monthDay = deadline.slice(5, 10).replace('-', '/');
  const time = deadline.includes('T') ? deadline.slice(11, 16) : '';
  return time ? `${monthDay} · ${time}` : monthDay;
}

export function TaskDetailSheet({
  task,
  onClose,
  extraActionLabel,
  onExtraAction,
}: TaskDetailSheetProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [status, setStatus] = useState<'active' | 'completed' | 'snoozed'>('active');
  const [collaboratorIds, setCollaboratorIds] = useState<number[]>([]);
  const [error, setError] = useState('');

  const { data: contacts = [] } = useQuery({
    queryKey: ['people', 'contacts'],
    queryFn: GetContactsAPI,
    enabled: !!task,
  });

  const scopedContacts = useMemo(
    () =>
      task?.jobContext
        ? contacts.filter((contact) => contact.context?.slug === task.jobContext)
        : contacts,
    [contacts, task?.jobContext]
  );

  useEffect(() => {
    if (!task) {
      setTitle('');
      setNextAction('');
      setStatus('active');
      setCollaboratorIds([]);
      setError('');
      return;
    }

    setTitle(task.title);
    setNextAction(task.nextAction ?? '');
    setStatus((task.status as 'active' | 'completed' | 'snoozed') || 'active');
    setCollaboratorIds((task.collaborators ?? []).map((collaborator) => collaborator.id));
    setError('');
  }, [task]);

  const updateMutation = useMutation({
    mutationFn: () =>
      UpdateTaskAPI(task!.id, {
        title: title.trim(),
        next_action: nextAction.trim(),
        status,
        collaborator_ids: collaboratorIds,
      }),
    onSuccess: async (_, variables) => {
      if (status === 'completed') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'completed'] });
      void refreshTodayTasksWidget().catch(() => {});
      onClose();
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not save changes.');
    },
  });

  const snoozeMutation = useMutation({
    mutationFn: () => SnoozeUntilTomorrowAPI(task!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      void refreshTodayTasksWidget().catch(() => {});
      onClose();
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not snooze task.');
    },
  });

  const [showDatePicker, setShowDatePicker] = useState(false);

  const deferMutation = useMutation({
    mutationFn: (iso: string) => DeferUntilAPI(task!.id, iso),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      void refreshTodayTasksWidget().catch(() => {});
      onClose();
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not defer task.');
    },
  });

  const bringBackMutation = useMutation({
    mutationFn: () => BringBackNowAPI(task!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      void refreshTodayTasksWidget().catch(() => {});
      onClose();
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not bring task back.');
    },
  });

  const deferredUntilDate = task?.deferredUntil ? new Date(task.deferredUntil) : null;
  const isCurrentlyDeferred = deferredUntilDate && deferredUntilDate > new Date();

  function handleDatePicked(event: DateTimePickerEvent, picked?: Date) {
    if (Platform.OS !== 'ios') setShowDatePicker(false);
    if (event.type !== 'set' || !picked) return;
    if (Platform.OS === 'ios') setShowDatePicker(false);
    deferMutation.mutate(pickedDateToIso(picked));
  }

  const minDeferDate = useMemo(() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    t.setHours(0, 0, 0, 0);
    return t;
  }, [task?.id]);

  function toggleCollaborator(contactId: number) {
    setCollaboratorIds((current) =>
      current.includes(contactId)
        ? current.filter((id) => id !== contactId)
        : [...current, contactId]
    );
  }

  function handleStatusPress(nextStatus: 'completed' | 'snoozed') {
    setStatus((current) => (current === nextStatus ? 'active' : nextStatus));
  }

  function handleSave() {
    if (!task || updateMutation.isPending) return;
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    setError('');
    updateMutation.mutate();
  }

  return (
    <BottomSheet
      visible={!!task}
      onClose={onClose}
      title="Task"
      snapHeight={560}
      scrollable={false}
    >
      <View style={styles.frame}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <Input label="Title" value={title} onChangeText={setTitle} />
            <Input
              label="Next action (optional)"
              value={nextAction}
              onChangeText={setNextAction}
              placeholder="Open findings doc"
            />
            {task?.project?.title ? (
              <Text style={styles.projectText}>{task.project.title}</Text>
            ) : null}

            <View style={styles.metaGrid}>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Priority</Text>
                <Text style={styles.metaValue}>P{task?.priority}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Estimate</Text>
                <Text style={styles.metaValue}>{task?.estimatedMinutes || 0} min</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Deadline</Text>
                <Text style={styles.metaValue}>{formatTaskDeadline(task?.deadline)}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Context</Text>
                <Text style={styles.metaValue}>{task?.jobContext || 'Unassigned'}</Text>
              </View>
            </View>

            <Text style={styles.sectionLabel}>Status</Text>
            <View style={styles.optionWrap}>
              <TouchableOpacity
                style={[styles.statusChip, status === 'completed' && styles.statusChipDone]}
                onPress={() => handleStatusPress('completed')}
                activeOpacity={0.85}
              >
                <Text style={[styles.statusChipText, status === 'completed' && styles.statusChipTextDone]}>
                  Done
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.statusChip, status === 'snoozed' && styles.statusChipSnoozed]}
                onPress={() => handleStatusPress('snoozed')}
                activeOpacity={0.85}
              >
                <Text style={[styles.statusChipText, status === 'snoozed' && styles.statusChipTextSnoozed]}>
                  Snooze
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>Defer</Text>
            {isCurrentlyDeferred ? (
              <View style={styles.deferredRow}>
                <Text style={styles.deferredText}>
                  Hidden until {deferredUntilDate!.toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </Text>
                <TouchableOpacity
                  onPress={() => bringBackMutation.mutate()}
                  disabled={bringBackMutation.isPending}
                  activeOpacity={0.85}
                >
                  <Text style={styles.bringBackText}>
                    {bringBackMutation.isPending ? 'Clearing…' : 'Bring back'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.optionWrap}>
                {getDeferPresets().map((preset) => (
                  <TouchableOpacity
                    key={preset.label}
                    style={styles.optionChip}
                    onPress={() => deferMutation.mutate(preset.iso)}
                    disabled={deferMutation.isPending}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.optionChipText}>{preset.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={styles.optionChip}
                  onPress={() => setShowDatePicker(true)}
                  disabled={deferMutation.isPending}
                  activeOpacity={0.85}
                >
                  <Text style={styles.optionChipText}>Pick date…</Text>
                </TouchableOpacity>
              </View>
            )}
            {showDatePicker && (
              <DateTimePicker
                value={minDeferDate}
                mode="date"
                minimumDate={minDeferDate}
                onChange={handleDatePicked}
              />
            )}

            <Text style={styles.sectionLabel}>Collaborators</Text>
            {scopedContacts.length === 0 ? (
              <Text style={styles.hintText}>No contacts available in this context.</Text>
            ) : (
              <View style={styles.optionWrap}>
                {scopedContacts.map((contact: Contact) => {
                  const selected = collaboratorIds.includes(contact.id);
                  return (
                    <TouchableOpacity
                      key={contact.id}
                      style={[styles.optionChip, selected && styles.optionChipActive]}
                      onPress={() => toggleCollaborator(contact.id)}
                      activeOpacity={0.85}
                    >
                      <Text style={[styles.optionChipText, selected && styles.optionChipTextActive]}>
                        {contact.handle ? `@${contact.handle}` : contact.fullName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {task?.aiDescription ? (
              <>
                <Text style={styles.sectionLabel}>AI Description</Text>
                <View style={styles.descriptionBox}>
                  <Text style={styles.descriptionText}>{task.aiDescription}</Text>
                </View>
              </>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Button
            label={updateMutation.isPending ? 'Saving…' : 'Save Changes'}
            onPress={handleSave}
            fullWidth
          />
          <Button
            label={snoozeMutation.isPending ? 'Snoozing…' : 'Not today'}
            onPress={() => {
              if (!task || snoozeMutation.isPending) return;
              snoozeMutation.mutate();
            }}
            variant="ghost"
            fullWidth
            style={{ marginTop: Spacing.sm }}
          />
          {extraActionLabel && onExtraAction ? (
            <Button
              label={extraActionLabel}
              onPress={onExtraAction}
              variant="ghost"
              fullWidth
              style={{ marginTop: Spacing.sm }}
            />
          ) : null}
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.md,
  },
  content: {
    paddingHorizontal: Spacing.xl,
  },
  projectText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: Spacing.sm,
  },
  metaGrid: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  metaItem: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.lg,
  },
  metaLabel: {
    ...Typography.labelCaps,
    color: Colors.textTertiary,
    marginBottom: 4,
  },
  metaValue: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
  sectionLabel: {
    ...Typography.labelCaps,
    color: Colors.textTertiary,
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  optionChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  optionChipText: {
    ...Typography.bodySmallMedium,
    color: Colors.textSecondary,
  },
  optionChipTextActive: {
    color: Colors.accent,
  },
  statusChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  statusChipDone: {
    borderColor: Colors.success,
    backgroundColor: Colors.successLight,
  },
  statusChipSnoozed: {
    borderColor: Colors.warning,
    backgroundColor: Colors.warningLight,
  },
  statusChipText: {
    ...Typography.bodySmallMedium,
    color: Colors.textSecondary,
  },
  statusChipTextDone: {
    color: Colors.success,
  },
  statusChipTextSnoozed: {
    color: Colors.warning,
  },
  hintText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  deferredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  deferredText: {
    ...Typography.bodySmall,
    color: Colors.textPrimary,
    flex: 1,
  },
  bringBackText: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
  },
  descriptionBox: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
  },
  descriptionText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  errorText: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.lg,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.white,
  },
});

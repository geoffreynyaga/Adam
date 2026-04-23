import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { GetContactsAPI, type Contact } from '@/api/people';
import { CreateTaskAPI, GetProjectsAPI } from '@/api/tasks';
import { GetJobContextsAPI, type JobContext } from '@/api/contexts';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

interface TaskFormSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function TaskFormSheet({ visible, onClose }: TaskFormSheetProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [contextSlug, setContextSlug] = useState('');
  const [projectId, setProjectId] = useState<number | null>(null);
  const [priority, setPriority] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [hours, setHours] = useState('0');
  const [minutes, setMinutes] = useState('15');
  const [collaboratorIds, setCollaboratorIds] = useState<number[]>([]);
  const [error, setError] = useState('');

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: GetJobContextsAPI,
    enabled: visible,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: GetProjectsAPI,
    enabled: visible,
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ['people', 'contacts'],
    queryFn: GetContactsAPI,
    enabled: visible,
  });

  const createTaskMutation = useMutation({
    mutationFn: CreateTaskAPI,
    onSuccess: () => {
      resetAndClose();
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'completed'] });
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not save task.');
    },
  });

  const scopedProjects = contextSlug
    ? projects.filter((project) => project.context?.slug === contextSlug)
    : projects;

  const scopedContacts = contextSlug
    ? contacts.filter((contact) => contact.context?.slug === contextSlug)
    : [];

  function reset() {
    setTitle('');
    setContextSlug('');
    setProjectId(null);
    setPriority(3);
    setDeadlineDate('');
    setDeadlineTime('');
    setHours('0');
    setMinutes('15');
    setCollaboratorIds([]);
    setError('');
  }

  function resetAndClose() {
    reset();
    onClose();
  }

  function toggleCollaborator(id: number) {
    setCollaboratorIds((current) =>
      current.includes(id) ? current.filter((existing) => existing !== id) : [...current, id]
    );
  }

  function submit() {
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    if (!contextSlug) {
      setError('Select a context.');
      return;
    }

    const parsedHours = Math.max(Number.parseInt(hours || '0', 10) || 0, 0);
    const parsedMinutes = Math.max(Number.parseInt(minutes || '0', 10) || 0, 0);
    const estimatedMinutes = parsedHours * 60 + parsedMinutes;

    if (estimatedMinutes > 120) {
      setError('Tasks must be 2 hours or less. Split bigger work into smaller tasks.');
      return;
    }

    setError('');

    createTaskMutation.mutate({
      title: title.trim(),
      context_slug: contextSlug,
      priority,
      project_id: projectId,
      collaborator_ids: collaboratorIds.length ? collaboratorIds : undefined,
      deadline: deadlineDate ? `${deadlineDate}T${deadlineTime || '23:59'}:00` : null,
      estimated_minutes: estimatedMinutes || undefined,
    });
  }

  return (
    <BottomSheet visible={visible} onClose={resetAndClose} title="New Task">
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.content}>
          <Input
            label="Task title"
            placeholder="Start with a verb - review, send, call"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.formLabel}>Context</Text>
          <View style={styles.optionWrap}>
            {jobContexts.map((context: JobContext) => (
              <TouchableOpacity
                key={context.slug}
                style={[styles.optionChip, contextSlug === context.slug && styles.optionChipActive]}
                onPress={() => {
                  setContextSlug(context.slug);
                  setProjectId(null);
                  setCollaboratorIds([]);
                }}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.optionChipText,
                    contextSlug === context.slug && styles.optionChipTextActive,
                  ]}
                >
                  {context.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.formLabel, styles.fieldTop]}>Project</Text>
          <View style={styles.optionStack}>
            <TouchableOpacity
              style={[styles.selectRow, projectId === null && styles.selectRowActive]}
              onPress={() => setProjectId(null)}
              activeOpacity={0.85}
            >
              <Text style={[styles.selectRowText, projectId === null && styles.selectRowTextActive]}>
                No project
              </Text>
            </TouchableOpacity>
            {scopedProjects.map((project) => (
              <TouchableOpacity
                key={project.id}
                style={[styles.selectRow, projectId === project.id && styles.selectRowActive]}
                onPress={() => setProjectId(project.id)}
                activeOpacity={0.85}
              >
                <Text style={[styles.selectRowText, projectId === project.id && styles.selectRowTextActive]}>
                  {project.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.formLabel, styles.fieldTop]}>Priority</Text>
          <View style={styles.optionWrap}>
            {[1, 2, 3, 4, 5].map((level) => (
              <TouchableOpacity
                key={level}
                style={[styles.priorityOption, priority === level && styles.priorityOptionActive]}
                onPress={() => setPriority(level as 1 | 2 | 3 | 4 | 5)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.priorityOptionNumber,
                    priority === level && styles.priorityOptionNumberActive,
                  ]}
                >
                  {level}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Input
            label="Due date"
            placeholder="YYYY-MM-DD"
            containerStyle={{ marginTop: Spacing.lg }}
            value={deadlineDate}
            onChangeText={setDeadlineDate}
          />
          <Input
            label="Due time"
            placeholder="23:59"
            containerStyle={{ marginTop: Spacing.lg }}
            value={deadlineTime}
            onChangeText={setDeadlineTime}
          />
          <View style={styles.timeRow}>
            <Input
              label="Hours"
              placeholder="0"
              keyboardType="number-pad"
              containerStyle={styles.timeInput}
              value={hours}
              onChangeText={setHours}
            />
            <Input
              label="Minutes"
              placeholder="15"
              keyboardType="number-pad"
              containerStyle={styles.timeInput}
              value={minutes}
              onChangeText={setMinutes}
            />
          </View>

          {scopedContacts.length > 0 && (
            <>
              <Text style={[styles.formLabel, styles.fieldTop]}>Collaborators</Text>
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
                        {contact.handle || contact.fullName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {error ? <Text style={styles.formError}>{error}</Text> : null}

          <Button
            label={createTaskMutation.isPending ? 'Creating…' : 'Add Task'}
            onPress={submit}
            loading={createTaskMutation.isPending}
            fullWidth
            style={{ marginTop: Spacing.lg }}
          />
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: Spacing.md,
  },
  content: {
    paddingHorizontal: Spacing.xl,
  },
  formLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  fieldTop: {
    marginTop: Spacing.lg,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionStack: {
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
  selectRow: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  selectRowActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  selectRowText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  selectRowTextActive: {
    color: Colors.accent,
  },
  priorityOption: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityOptionActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  priorityOptionNumber: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  priorityOptionNumberActive: {
    color: Colors.accent,
  },
  timeRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.lg,
  },
  timeInput: {
    flex: 1,
  },
  formError: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.md,
  },
});

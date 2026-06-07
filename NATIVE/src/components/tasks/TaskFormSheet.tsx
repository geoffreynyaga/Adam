import DateTimePicker from '@react-native-community/datetimepicker';
import { Picker } from '@react-native-picker/picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { GetContactsAPI, type Contact } from '@/api/people';
import { CreateTaskAPI, GetProjectsAPI, type ApiProject } from '@/api/tasks';
import { refreshTodayTasksWidget } from '@/features/widgets/TodayTasksWidgetSync';
import { GetJobContextsAPI, type JobContext } from '@/api/contexts';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

interface TaskFormSheetProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Formats the deadline date for the compact trigger button.
 */
function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Formats the deadline time for the compact trigger button.
 */
function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * Serializes a local date into the backend deadline string expected by the API.
 */
function buildDeadlineISO(date: Date): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}T${h}:${mi}:00`;
}

function PickerTrigger({
  value,
  placeholder,
  onPress,
  disabled,
}: {
  value: string;
  placeholder: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.pickerTrigger, disabled && styles.pickerTriggerDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
    >
      <Text style={value ? styles.pickerTriggerValue : styles.pickerTriggerPlaceholder}>
        {value || placeholder}
      </Text>
    </TouchableOpacity>
  );
}

function DatePickerPanel({
  visible,
  value,
  mode,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  value: Date;
  mode: 'date' | 'time';
  onClose: () => void;
  onConfirm: (date: Date) => void;
}) {
  const [temp, setTemp] = useState(value);

  useEffect(() => {
    if (visible) {
      setTemp(value);
    }
  }, [visible, value]);

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.inlinePanel}>
      <View style={styles.inlineHeader}>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.inlineHeaderCancel}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            onConfirm(temp);
            onClose();
          }}
        >
          <Text style={styles.inlineHeaderDone}>Done</Text>
        </TouchableOpacity>
      </View>
      <DateTimePicker
        value={temp}
        mode={mode}
        display="spinner"
        onChange={(_, date) => {
          if (date) {
            setTemp(date);
          }
        }}
        style={styles.spinner}
      />
    </View>
  );
}

function ProjectPickerPanel({
  visible,
  onClose,
  projects,
  selectedId,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  projects: ApiProject[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) {
      setQuery('');
    }
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return projects;
    }
    return projects.filter((project) => project.title.toLowerCase().includes(q));
  }, [projects, query]);

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.inlinePanel}>
      <View style={styles.inlineHeader}>
        <Text style={styles.inlineTitle}>Project</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.inlineHeaderDone}>Done</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search projects"
          placeholderTextColor={Colors.textDisabled}
          autoFocus
          clearButtonMode="while-editing"
        />
      </View>
      <ScrollView
        style={styles.inlineList}
        contentContainerStyle={styles.inlineListContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        <TouchableOpacity
          style={[styles.pickerItem, selectedId === null && styles.pickerItemActive]}
          onPress={() => {
            onSelect(null);
            onClose();
          }}
          activeOpacity={0.75}
        >
          <Text style={[styles.pickerItemText, selectedId === null && styles.pickerItemTextActive]}>
            No project
          </Text>
          {selectedId === null && <Text style={styles.checkmark}>✓</Text>}
        </TouchableOpacity>
        {filtered.map((project) => {
          const selected = project.id === selectedId;
          return (
            <TouchableOpacity
              key={project.id}
              style={[styles.pickerItem, selected && styles.pickerItemActive]}
              onPress={() => {
                onSelect(project.id);
                onClose();
              }}
              activeOpacity={0.75}
            >
              <Text style={[styles.pickerItemText, selected && styles.pickerItemTextActive]}>
                {project.title}
              </Text>
              {selected && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          );
        })}
        {filtered.length === 0 && <Text style={styles.pickerEmpty}>No matching projects.</Text>}
      </ScrollView>
    </View>
  );
}

function CollaboratorPickerPanel({
  visible,
  onClose,
  contacts,
  selectedIds,
  onToggle,
}: {
  visible: boolean;
  onClose: () => void;
  contacts: Contact[];
  selectedIds: number[];
  onToggle: (id: number) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) {
      setQuery('');
    }
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return contacts;
    }
    return contacts.filter(
      (contact) =>
        contact.fullName.toLowerCase().includes(q) ||
        (contact.handle ?? '').toLowerCase().includes(q)
    );
  }, [contacts, query]);

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.inlinePanel}>
      <View style={styles.inlineHeader}>
        <Text style={styles.inlineTitle}>Collaborators</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.inlineHeaderDone}>Done</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name or handle"
          placeholderTextColor={Colors.textDisabled}
          autoFocus
          clearButtonMode="while-editing"
        />
      </View>
      <ScrollView
        style={styles.inlineList}
        contentContainerStyle={styles.inlineListContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        {filtered.map((contact) => {
          const selected = selectedIds.includes(contact.id);
          return (
            <TouchableOpacity
              key={contact.id}
              style={[styles.pickerItem, selected && styles.pickerItemActive]}
              onPress={() => onToggle(contact.id)}
              activeOpacity={0.75}
            >
              <View style={styles.pickerItemContent}>
                <Text style={[styles.pickerItemText, selected && styles.pickerItemTextActive]}>
                  {contact.fullName}
                </Text>
                {contact.handle && <Text style={styles.pickerItemSub}>{contact.handle}</Text>}
              </View>
              {selected && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          );
        })}
        {filtered.length === 0 && <Text style={styles.pickerEmpty}>No matching collaborators.</Text>}
      </ScrollView>
    </View>
  );
}

export function TaskFormSheet({ visible, onClose }: TaskFormSheetProps) {
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [contextSlug, setContextSlug] = useState('');
  const [projectId, setProjectId] = useState<number | null>(null);
  const [priority, setPriority] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [deadlineDate, setDeadlineDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showProjectPicker, setShowProjectPicker] = useState(false);
  const [showCollaboratorPicker, setShowCollaboratorPicker] = useState(false);
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(15);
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

  const scopedProjects = contextSlug
    ? projects.filter((project) => project.context?.slug === contextSlug)
    : projects;

  const scopedContacts = contextSlug
    ? contacts.filter((contact) => contact.context?.slug === contextSlug)
    : [];

  const selectedProject = projects.find((project) => project.id === projectId) ?? null;
  const selectedContacts = scopedContacts.filter((contact) => collaboratorIds.includes(contact.id));
  const isFormValid = title.trim().length > 0 && contextSlug.length > 0;

  const createTaskMutation = useMutation({
    mutationFn: CreateTaskAPI,
    onSuccess: () => {
      resetAndClose();
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'completed'] });
      void refreshTodayTasksWidget().catch(() => {});
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not save task.');
    },
  });

  function reset() {
    setTitle('');
    setContextSlug('');
    setProjectId(null);
    setPriority(3);
    setDeadlineDate(null);
    setHours(0);
    setMinutes(15);
    setCollaboratorIds([]);
    setError('');
    setShowDatePicker(false);
    setShowTimePicker(false);
    setShowProjectPicker(false);
    setShowCollaboratorPicker(false);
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

  function handleDateConfirm(date: Date) {
    const updated = new Date(date);
    if (deadlineDate) {
      updated.setHours(deadlineDate.getHours(), deadlineDate.getMinutes(), 0, 0);
    } else {
      updated.setHours(23, 59, 0, 0);
    }
    setDeadlineDate(updated);
  }

  function handleTimeConfirm(date: Date) {
    if (!deadlineDate) {
      return;
    }
    const updated = new Date(deadlineDate);
    updated.setHours(date.getHours(), date.getMinutes(), 0, 0);
    setDeadlineDate(updated);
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

    const estimatedMinutes = hours * 60 + minutes;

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
      deadline: deadlineDate ? buildDeadlineISO(deadlineDate) : null,
      estimated_minutes: estimatedMinutes || undefined,
    });
  }

  return (
    <BottomSheet visible={visible} onClose={resetAndClose} title="New Task">
      <View style={styles.content}>
        <Input
          label="Task title"
          placeholder="Start with a verb -- review, send, call"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={[styles.fieldLabel, styles.fieldTop]}>Context</Text>
        <View style={styles.chipRow}>
          {jobContexts.map((ctx: JobContext) => (
            <TouchableOpacity
              key={ctx.slug}
              style={[styles.chip, contextSlug === ctx.slug && styles.chipActive]}
              onPress={() => {
                setContextSlug(ctx.slug);
                setProjectId(null);
                setCollaboratorIds([]);
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.chipText, contextSlug === ctx.slug && styles.chipTextActive]}>
                {ctx.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.fieldLabel, styles.fieldTop]}>Project</Text>
        <PickerTrigger
          value={selectedProject?.title ?? ''}
          placeholder="No project"
          onPress={() => {
            setShowProjectPicker((current) => !current);
            setShowDatePicker(false);
            setShowTimePicker(false);
            setShowCollaboratorPicker(false);
          }}
        />
        {selectedProject && (
          <TouchableOpacity onPress={() => setProjectId(null)}>
            <Text style={styles.clearLink}>Clear project</Text>
          </TouchableOpacity>
        )}
        <ProjectPickerPanel
          visible={showProjectPicker}
          onClose={() => setShowProjectPicker(false)}
          projects={scopedProjects}
          selectedId={projectId}
          onSelect={setProjectId}
        />

        <Text style={[styles.fieldLabel, styles.fieldTop]}>Priority</Text>
        <View style={styles.chipRow}>
          {([1, 2, 3, 4, 5] as const).map((level) => (
            <TouchableOpacity
              key={level}
              style={[styles.priorityChip, priority === level && styles.priorityChipActive]}
              onPress={() => setPriority(level)}
              activeOpacity={0.85}
            >
              <Text style={[styles.priorityChipText, priority === level && styles.priorityChipTextActive]}>
                {level}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.fieldLabel, styles.fieldTop]}>Due date</Text>
        <View style={styles.dateRow}>
          <View style={styles.dateCell}>
            <PickerTrigger
              value={deadlineDate ? formatDate(deadlineDate) : ''}
              placeholder="No date"
              onPress={() => {
                setShowDatePicker((current) => !current);
                setShowTimePicker(false);
                setShowProjectPicker(false);
                setShowCollaboratorPicker(false);
              }}
            />
          </View>
          <View style={styles.dateCell}>
            <PickerTrigger
              value={deadlineDate ? formatTime(deadlineDate) : ''}
              placeholder="Time"
              onPress={() => {
                setShowTimePicker((current) => !current);
                setShowDatePicker(false);
                setShowProjectPicker(false);
                setShowCollaboratorPicker(false);
              }}
              disabled={!deadlineDate}
            />
          </View>
        </View>
        <DatePickerPanel
          visible={showDatePicker}
          value={deadlineDate ?? new Date()}
          mode="date"
          onClose={() => setShowDatePicker(false)}
          onConfirm={handleDateConfirm}
        />
        <DatePickerPanel
          visible={showTimePicker}
          value={deadlineDate ?? new Date()}
          mode="time"
          onClose={() => setShowTimePicker(false)}
          onConfirm={handleTimeConfirm}
        />
        {deadlineDate && (
          <TouchableOpacity onPress={() => setDeadlineDate(null)}>
            <Text style={styles.clearLink}>Clear date</Text>
          </TouchableOpacity>
        )}

        <Text style={[styles.fieldLabel, styles.fieldTop]}>Estimated time</Text>
        <Text style={styles.durationHint}>Native wheel pickers with haptic feedback.</Text>
        <View style={styles.timeRow}>
          <View style={styles.timeCell}>
            <View style={styles.nativePickerShell}>
              <Picker
                selectedValue={hours}
                onValueChange={(value) => setHours(Number(value))}
                itemStyle={styles.nativePickerItem}
              >
                {[0, 1, 2].map((value) => (
                  <Picker.Item key={value} label={`${value} h`} value={value} />
                ))}
              </Picker>
            </View>
          </View>
          <View style={styles.timeCell}>
            <View style={styles.nativePickerShell}>
              <Picker
                selectedValue={minutes}
                onValueChange={(value) => setMinutes(Number(value))}
                itemStyle={styles.nativePickerItem}
              >
                {Array.from({ length: 60 }, (_, index) => index).map((value) => (
                  <Picker.Item key={value} label={String(value).padStart(2, '0')} value={value} />
                ))}
              </Picker>
            </View>
          </View>
        </View>

        {scopedContacts.length > 0 && (
          <>
            <Text style={[styles.fieldLabel, styles.fieldTop]}>Collaborators</Text>
            {selectedContacts.length > 0 && (
              <View style={[styles.chipRow, { marginBottom: Spacing.sm }]}>
                {selectedContacts.map((contact: Contact) => (
                  <TouchableOpacity
                    key={contact.id}
                    style={styles.selectedChip}
                    onPress={() => toggleCollaborator(contact.id)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.selectedChipText}>
                      {contact.handle ?? contact.fullName}
                    </Text>
                    <Text style={styles.selectedChipRemove}> x</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <PickerTrigger
              value=""
              placeholder="Search collaborators"
              onPress={() => {
                setShowCollaboratorPicker((current) => !current);
                setShowDatePicker(false);
                setShowTimePicker(false);
                setShowProjectPicker(false);
              }}
            />
            <CollaboratorPickerPanel
              visible={showCollaboratorPicker}
              onClose={() => setShowCollaboratorPicker(false)}
              contacts={scopedContacts}
              selectedIds={collaboratorIds}
              onToggle={toggleCollaborator}
            />
          </>
        )}

        {error ? <Text style={styles.formError}>{error}</Text> : null}

        <Button
          label={createTaskMutation.isPending ? 'Creating...' : 'Add Task'}
          onPress={submit}
          loading={createTaskMutation.isPending}
          disabled={!isFormValid}
          fullWidth
          style={{ marginTop: Spacing.lg }}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  fieldLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  fieldTop: {
    marginTop: Spacing.lg,
  },
  durationHint: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginBottom: Spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  chipText: {
    ...Typography.bodySmallMedium,
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.accent,
  },
  priorityChip: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  priorityChipText: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  priorityChipTextActive: {
    color: Colors.accent,
  },
  pickerTrigger: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    minHeight: 52,
    justifyContent: 'center',
  },
  pickerTriggerDisabled: {
    opacity: 0.4,
  },
  pickerTriggerValue: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
  pickerTriggerPlaceholder: {
    ...Typography.body,
    color: Colors.textDisabled,
  },
  clearLink: {
    ...Typography.bodySmall,
    color: Colors.accent,
    marginTop: Spacing.xs,
  },
  dateRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  dateCell: {
    flex: 1,
  },
  timeRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  timeCell: {
    flex: 1,
  },
  nativePickerShell: {
    height: 182,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: Colors.white,
  },
  nativePickerItem: {
    fontSize: 18,
    color: Colors.textPrimary,
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  selectedChipText: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
  },
  selectedChipRemove: {
    ...Typography.bodySmall,
    color: Colors.accent,
  },
  formError: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.md,
  },
  inlinePanel: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.white,
    overflow: 'hidden',
  },
  inlineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  inlineTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  inlineHeaderCancel: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  inlineHeaderDone: {
    ...Typography.bodyMedium,
    color: Colors.accent,
  },
  spinner: {
    width: '100%',
    height: 220,
  },
  searchWrap: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    ...Typography.body,
    color: Colors.textPrimary,
  },
  inlineList: {
    maxHeight: 320,
  },
  inlineListContent: {
    paddingBottom: Spacing.sm,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pickerItemActive: {
    backgroundColor: Colors.accentMuted,
  },
  pickerItemContent: {
    flex: 1,
  },
  pickerItemText: {
    ...Typography.body,
    color: Colors.textPrimary,
    flex: 1,
  },
  pickerItemTextActive: {
    color: Colors.accent,
  },
  pickerItemSub: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  pickerEmpty: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  checkmark: {
    ...Typography.bodyMedium,
    color: Colors.accent,
    marginLeft: Spacing.sm,
  },
});

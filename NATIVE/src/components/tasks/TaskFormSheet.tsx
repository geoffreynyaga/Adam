import DateTimePicker from '@react-native-community/datetimepicker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { GetContactsAPI, type Contact } from '@/api/people';
import { CreateTaskAPI, GetProjectsAPI, type ApiProject } from '@/api/tasks';
import { GetJobContextsAPI, type JobContext } from '@/api/contexts';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

interface TaskFormSheetProps {
  visible: boolean;
  onClose: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function buildDeadlineISO(date: Date): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}T${h}:${mi}:00`;
}

// ─── PickerTrigger ────────────────────────────────────────────────────────────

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
      activeOpacity={0.7}
    >
      <Text style={value ? styles.pickerTriggerValue : styles.pickerTriggerPlaceholder}>
        {value || placeholder}
      </Text>
    </TouchableOpacity>
  );
}

// ─── DatePickerModal ──────────────────────────────────────────────────────────

function DatePickerModal({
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
    if (visible) setTemp(value);
  }, [visible]);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.dateOverlay}>
        <TouchableOpacity style={StyleSheet.absoluteFillObject} onPress={onClose} activeOpacity={1} />
        <View style={styles.dateSheet}>
          <View style={styles.dateHeader}>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.dateCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                onConfirm(temp);
                onClose();
              }}
            >
              <Text style={styles.dateDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
          <DateTimePicker
            value={temp}
            mode={mode}
            display="spinner"
            onChange={(_, date) => {
              if (date) setTemp(date);
            }}
            style={styles.dateTimePicker}
          />
        </View>
      </View>
    </Modal>
  );
}

// ─── ProjectPickerModal ───────────────────────────────────────────────────────

function ProjectPickerModal({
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
    if (!visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.title.toLowerCase().includes(q));
  }, [projects, query]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.pickerOverlay}>
        <View style={styles.pickerSheet}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Project</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.pickerDoneText}>Done</Text>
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

          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <TouchableOpacity
                style={[styles.pickerItem, selectedId === null && styles.pickerItemActive]}
                onPress={() => {
                  onSelect(null);
                  onClose();
                }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.pickerItemText,
                    selectedId === null && styles.pickerItemTextActive,
                  ]}
                >
                  No project
                </Text>
                {selectedId === null && <Text style={styles.checkmark}>✓</Text>}
              </TouchableOpacity>
            }
            ListEmptyComponent={
              <Text style={styles.pickerEmpty}>No matching projects.</Text>
            }
            renderItem={({ item }) => {
              const isSelected = item.id === selectedId;
              return (
                <TouchableOpacity
                  style={[styles.pickerItem, isSelected && styles.pickerItemActive]}
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.pickerItemText, isSelected && styles.pickerItemTextActive]}>
                    {item.title}
                  </Text>
                  {isSelected && <Text style={styles.checkmark}>✓</Text>}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

// ─── CollaboratorPickerModal ──────────────────────────────────────────────────

function CollaboratorPickerModal({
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
    if (!visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) => c.fullName.toLowerCase().includes(q) || (c.handle ?? '').toLowerCase().includes(q)
    );
  }, [contacts, query]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.pickerOverlay}>
        <View style={styles.pickerSheet}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Collaborators</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.pickerDoneText}>Done</Text>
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

          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={styles.pickerEmpty}>No matching collaborators.</Text>
            }
            renderItem={({ item }) => {
              const isSelected = selectedIds.includes(item.id);
              return (
                <TouchableOpacity
                  style={[styles.pickerItem, isSelected && styles.pickerItemActive]}
                  onPress={() => onToggle(item.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.pickerItemContent}>
                    <Text
                      style={[styles.pickerItemText, isSelected && styles.pickerItemTextActive]}
                    >
                      {item.fullName}
                    </Text>
                    {item.handle && (
                      <Text style={styles.pickerItemSub}>{item.handle}</Text>
                    )}
                  </View>
                  {isSelected && <Text style={styles.checkmark}>✓</Text>}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

// ─── TaskFormSheet ────────────────────────────────────────────────────────────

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

  const scopedProjects = contextSlug
    ? projects.filter((p) => p.context?.slug === contextSlug)
    : projects;

  const scopedContacts = contextSlug
    ? contacts.filter((c: Contact) => c.context?.slug === contextSlug)
    : [];

  const selectedProject = projects.find((p) => p.id === projectId) ?? null;
  const selectedContacts = scopedContacts.filter((c: Contact) => collaboratorIds.includes(c.id));
  const isFormValid = title.trim().length > 0 && contextSlug.length > 0;

  const createTaskMutation = useMutation({
    mutationFn: CreateTaskAPI,
    onSuccess: () => {
      resetAndClose();
      queryClient.invalidateQueries({ queryKey: ['tasks', 'active'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'stale'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', 'completed'] });
    },
    onError: (mutationError) => {
      setError(
        mutationError instanceof Error ? mutationError.message : 'Could not save task.'
      );
    },
  });

  function reset() {
    setTitle('');
    setContextSlug('');
    setProjectId(null);
    setPriority(3);
    setDeadlineDate(null);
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
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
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
    if (!deadlineDate) return;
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
      deadline: deadlineDate ? buildDeadlineISO(deadlineDate) : null,
      estimated_minutes: estimatedMinutes || undefined,
    });
  }

  return (
    <>
      <BottomSheet visible={visible} onClose={resetAndClose} title="New Task">
        <View style={styles.content}>
          {/* Title */}
          <Input
            label="Task title"
            placeholder="Start with a verb -- review, send, call"
            value={title}
            onChangeText={setTitle}
          />

          {/* Context */}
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

          {/* Project */}
          <Text style={[styles.fieldLabel, styles.fieldTop]}>Project</Text>
          <PickerTrigger
            value={selectedProject?.title ?? ''}
            placeholder="No project"
            onPress={() => setShowProjectPicker(true)}
          />
          {selectedProject && (
            <TouchableOpacity onPress={() => setProjectId(null)}>
              <Text style={styles.clearLink}>Clear project</Text>
            </TouchableOpacity>
          )}

          {/* Priority */}
          <Text style={[styles.fieldLabel, styles.fieldTop]}>Priority</Text>
          <View style={styles.chipRow}>
            {([1, 2, 3, 4, 5] as const).map((level) => (
              <TouchableOpacity
                key={level}
                style={[styles.priorityChip, priority === level && styles.priorityChipActive]}
                onPress={() => setPriority(level)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.priorityChipText,
                    priority === level && styles.priorityChipTextActive,
                  ]}
                >
                  {level}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Due date + time */}
          <Text style={[styles.fieldLabel, styles.fieldTop]}>Due date</Text>
          <View style={styles.dateRow}>
            <View style={styles.dateCell}>
              <PickerTrigger
                value={deadlineDate ? formatDate(deadlineDate) : ''}
                placeholder="No date"
                onPress={() => setShowDatePicker(true)}
              />
            </View>
            <View style={styles.dateCell}>
              <PickerTrigger
                value={deadlineDate ? formatTime(deadlineDate) : ''}
                placeholder="Time"
                onPress={() => setShowTimePicker(true)}
                disabled={!deadlineDate}
              />
            </View>
          </View>
          {deadlineDate && (
            <TouchableOpacity onPress={() => setDeadlineDate(null)}>
              <Text style={styles.clearLink}>Clear date</Text>
            </TouchableOpacity>
          )}

          {/* Estimated time */}
          <View style={styles.timeRow}>
            <Input
              label="Hours"
              placeholder="0"
              keyboardType="number-pad"
              containerStyle={styles.timeCell}
              value={hours}
              onChangeText={setHours}
            />
            <Input
              label="Minutes"
              placeholder="15"
              keyboardType="number-pad"
              containerStyle={styles.timeCell}
              value={minutes}
              onChangeText={setMinutes}
            />
          </View>

          {/* Collaborators */}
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
                onPress={() => setShowCollaboratorPicker(true)}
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

      <DatePickerModal
        visible={showDatePicker}
        value={deadlineDate ?? new Date()}
        mode="date"
        onClose={() => setShowDatePicker(false)}
        onConfirm={handleDateConfirm}
      />
      <DatePickerModal
        visible={showTimePicker}
        value={deadlineDate ?? new Date()}
        mode="time"
        onClose={() => setShowTimePicker(false)}
        onConfirm={handleTimeConfirm}
      />

      <ProjectPickerModal
        visible={showProjectPicker}
        onClose={() => setShowProjectPicker(false)}
        projects={scopedProjects}
        selectedId={projectId}
        onSelect={setProjectId}
      />

      <CollaboratorPickerModal
        visible={showCollaboratorPicker}
        onClose={() => setShowCollaboratorPicker(false)}
        contacts={scopedContacts}
        selectedIds={collaboratorIds}
        onToggle={toggleCollaborator}
      />
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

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

  // Context / priority chips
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

  // Priority chips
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

  // PickerTrigger (looks like an Input)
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

  // Clear link
  clearLink: {
    ...Typography.bodySmall,
    color: Colors.accent,
    marginTop: Spacing.xs,
  },

  // Date row
  dateRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  dateCell: {
    flex: 1,
  },

  // Estimated time row
  timeRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.lg,
  },
  timeCell: {
    flex: 1,
  },

  // Selected collaborator chips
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

  // Error
  formError: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.md,
  },

  // DatePickerModal
  dateOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(26, 25, 22, 0.4)',
  },
  dateSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingBottom: Spacing.xl,
  },
  dateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  dateCancelText: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  dateDoneText: {
    ...Typography.bodyMedium,
    color: Colors.accent,
  },
  dateTimePicker: {
    width: '100%',
  },

  // SearchPickerModal shared styles
  pickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(26, 25, 22, 0.4)',
  },
  pickerSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    maxHeight: '75%',
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pickerTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  pickerDoneText: {
    ...Typography.bodyMedium,
    color: Colors.accent,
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
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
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
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  checkmark: {
    ...Typography.bodyMedium,
    color: Colors.accent,
    marginLeft: Spacing.sm,
  },
});

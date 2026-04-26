import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

import { styles } from '../styles';
import type { DeviceEvent, JobContext, ProjectOption } from '../types';

/**
 * Note capture sheet for promoting a staged calendar event into a confirmed meeting.
 */
export function MeetingNotesSheet({
  visible,
  event,
  contexts,
  projects,
  selectedContextSlug,
  selectedProjectId,
  notesOneOnOne,
  notesMarkdown,
  notesError,
  isSaving,
  onClose,
  onChangeNotes,
  onSelectContext,
  onSelectProject,
  onToggleOneOnOne,
  onSave,
}: {
  visible: boolean;
  event: DeviceEvent | null;
  contexts: JobContext[];
  projects: ProjectOption[];
  selectedContextSlug: string;
  selectedProjectId: number | null;
  notesOneOnOne: boolean;
  notesMarkdown: string;
  notesError: string;
  isSaving: boolean;
  onClose: () => void;
  onChangeNotes: (value: string) => void;
  onSelectContext: (slug: string) => void;
  onSelectProject: (projectId: number | null) => void;
  onToggleOneOnOne: () => void;
  onSave: () => void;
}) {
  const [projectQuery, setProjectQuery] = useState('');
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

  const visibleProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          (!selectedContextSlug || !p.contextSlug || p.contextSlug === selectedContextSlug) &&
          (!projectQuery || p.title.toLowerCase().includes(projectQuery.toLowerCase()))
      ),
    [projects, selectedContextSlug, projectQuery]
  );

  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  function handleSelectProject(id: number | null) {
    onSelectProject(id);
    setProjectQuery('');
    setProjectDropdownOpen(false);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Meeting notes">
      <View style={styles.sheetContent}>
        <Text style={styles.sheetDescription}>
          Paste the meeting summary, choose where it belongs, then save it to your notes vault.
        </Text>
        <Input
          label="Summary"
          multiline
          numberOfLines={8}
          textAlignVertical="top"
          placeholder="Paste the Gemini meeting summary here"
          value={notesMarkdown}
          onChangeText={onChangeNotes}
          style={styles.notesInput}
        />

        <Text style={styles.optionLabel}>Context</Text>
        <View style={styles.optionGroup}>
          {contexts.map((context) => {
            const active = selectedContextSlug === context.slug;
            return (
              <TouchableOpacity
                key={context.id}
                style={[styles.optionChip, active && styles.optionChipActive]}
                onPress={() => onSelectContext(context.slug)}
                activeOpacity={0.85}
              >
                <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                  {context.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.optionLabel}>Project</Text>
        <TouchableOpacity
          style={[pickerStyles.trigger, projectDropdownOpen && pickerStyles.triggerOpen]}
          onPress={() => setProjectDropdownOpen((prev) => !prev)}
          activeOpacity={0.85}
        >
          <Text style={selectedProject ? pickerStyles.triggerValueSelected : pickerStyles.triggerPlaceholder}>
            {selectedProject ? selectedProject.title : 'None'}
          </Text>
          <Ionicons
            name={projectDropdownOpen ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={Colors.textTertiary}
          />
        </TouchableOpacity>

        {projectDropdownOpen && (
          <View style={pickerStyles.dropdown}>
            <View style={pickerStyles.searchRow}>
              <Ionicons name="search" size={15} color={Colors.textTertiary} />
              <TextInput
                style={pickerStyles.searchInput}
                placeholder="Search projects..."
                placeholderTextColor={Colors.textTertiary}
                value={projectQuery}
                onChangeText={setProjectQuery}
                autoFocus
              />
              {projectQuery.length > 0 && (
                <TouchableOpacity onPress={() => setProjectQuery('')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                  <Ionicons name="close-circle" size={15} color={Colors.textTertiary} />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[pickerStyles.option, selectedProjectId === null && pickerStyles.optionSelected]}
              onPress={() => handleSelectProject(null)}
            >
              <Text style={[pickerStyles.optionText, selectedProjectId === null && pickerStyles.optionTextSelected]}>
                None
              </Text>
              {selectedProjectId === null && <Ionicons name="checkmark" size={15} color={Colors.accent} />}
            </TouchableOpacity>

            {visibleProjects.map((project) => (
              <TouchableOpacity
                key={project.id}
                style={[pickerStyles.option, selectedProjectId === project.id && pickerStyles.optionSelected]}
                onPress={() => handleSelectProject(project.id)}
              >
                <Text
                  style={[pickerStyles.optionText, selectedProjectId === project.id && pickerStyles.optionTextSelected]}
                  numberOfLines={1}
                >
                  {project.title}
                </Text>
                {selectedProjectId === project.id && <Ionicons name="checkmark" size={15} color={Colors.accent} />}
              </TouchableOpacity>
            ))}

            {visibleProjects.length === 0 && projectQuery.length > 0 && (
              <Text style={pickerStyles.emptyText}>No projects match "{projectQuery}"</Text>
            )}
          </View>
        )}

        <TouchableOpacity style={styles.toggleRow} onPress={onToggleOneOnOne} activeOpacity={0.85}>
          <View>
            <Text style={styles.toggleTitle}>1-on-1</Text>
            <Text style={styles.toggleHint}>
              Save to the contact meeting log when there is a single matched attendee.
            </Text>
          </View>
          <Ionicons
            name={notesOneOnOne ? 'checkmark-circle' : 'ellipse-outline'}
            color={notesOneOnOne ? Colors.accent : Colors.textTertiary}
            size={22}
          />
        </TouchableOpacity>

        {notesError ? <Text style={styles.notesError}>{notesError}</Text> : null}

        <Button
          label={event?.notesSavedAt ? 'Save notes again' : 'Save notes'}
          onPress={onSave}
          loading={isSaving}
          fullWidth
          style={styles.saveButton}
        />
      </View>
    </BottomSheet>
  );
}

const pickerStyles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  triggerOpen: {
    borderColor: Colors.accent,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  triggerPlaceholder: {
    ...Typography.body,
    color: Colors.textTertiary,
    flex: 1,
  },
  triggerValueSelected: {
    ...Typography.body,
    color: Colors.textPrimary,
    flex: 1,
  },
  dropdown: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: Colors.accent,
    borderBottomLeftRadius: Radius.lg,
    borderBottomRightRadius: Radius.lg,
    backgroundColor: Colors.white,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    color: Colors.textPrimary,
    paddingVertical: 4,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  optionSelected: {
    backgroundColor: Colors.accentMuted,
  },
  optionText: {
    ...Typography.body,
    color: Colors.textPrimary,
    flex: 1,
  },
  optionTextSelected: {
    color: Colors.accent,
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/theme';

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
  const visibleProjects = projects.filter(
    (project) =>
      !selectedContextSlug ||
      !project.contextSlug ||
      project.contextSlug === selectedContextSlug
  );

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
        <View style={styles.optionGroup}>
          <TouchableOpacity
            style={[styles.optionChip, selectedProjectId === null && styles.optionChipActive]}
            onPress={() => onSelectProject(null)}
            activeOpacity={0.85}
          >
            <Text style={[styles.optionChipText, selectedProjectId === null && styles.optionChipTextActive]}>
              None
            </Text>
          </TouchableOpacity>
          {visibleProjects.slice(0, 8).map((project) => {
            const active = selectedProjectId === project.id;
            return (
              <TouchableOpacity
                key={project.id}
                style={[styles.optionChip, active && styles.optionChipActive]}
                onPress={() => onSelectProject(project.id)}
                activeOpacity={0.85}
              >
                <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                  {project.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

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

import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { ConfirmedMeetingRecord, SearchMeetingsAPI } from '@/api/calendar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

import { styles } from '../styles';
import type { DeviceEvent, JobContext, ProjectOption } from '../types';

export function MeetingNotesSheet({
  visible,
  event,
  contexts,
  projects,
  selectedContextSlug,
  selectedProjectId,
  notesOneOnOne,
  notesIsRecurring,
  notesMarkdown,
  notesError,
  isSaving,
  pathOverride,
  onClose,
  onChangeNotes,
  onSelectContext,
  onSelectProject,
  onSetOneOnOne,
  onSetIsRecurring,
  onSetPathOverride,
  onSave,
}: {
  visible: boolean;
  event: DeviceEvent | null;
  contexts: JobContext[];
  projects: ProjectOption[];
  selectedContextSlug: string;
  selectedProjectId: number | null;
  notesOneOnOne: boolean;
  notesIsRecurring: boolean;
  notesMarkdown: string;
  notesError: string;
  isSaving: boolean;
  pathOverride: string;
  onClose: () => void;
  onChangeNotes: (value: string) => void;
  onSelectContext: (slug: string) => void;
  onSelectProject: (projectId: number | null) => void;
  onSetOneOnOne: (value: boolean) => void;
  onSetIsRecurring: (value: boolean) => void;
  onSetPathOverride: (path: string) => void;
  onSave: () => void;
}) {
  const [projectQuery, setProjectQuery] = useState('');
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [pathEditOpen, setPathEditOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyQuery, setCopyQuery] = useState('');
  const [copyResults, setCopyResults] = useState<ConfirmedMeetingRecord[]>([]);
  const [copyLoading, setCopyLoading] = useState(false);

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

  async function handleCopySearch(q: string) {
    setCopyQuery(q);
    if (q.length < 2) {
      setCopyResults([]);
      return;
    }
    setCopyLoading(true);
    try {
      const results = await SearchMeetingsAPI(q);
      setCopyResults(results.filter((m) => m.notes_file_path));
    } catch {
      setCopyResults([]);
    } finally {
      setCopyLoading(false);
    }
  }

  function handleCopyFrom(meeting: ConfirmedMeetingRecord) {
    if (meeting.job_context?.slug) onSelectContext(meeting.job_context.slug);
    onSelectProject(meeting.project?.id ?? null);
    onSetOneOnOne(meeting.is_one_on_one);
    onSetIsRecurring(meeting.is_recurring);
    onSetPathOverride(meeting.notes_file_path);
    setCopyOpen(false);
    setCopyQuery('');
    setCopyResults([]);
  }

  const displayPath = pathOverride || event?.notesFilePath || '';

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

        <TouchableOpacity style={styles.toggleRow} onPress={() => onSetOneOnOne(!notesOneOnOne)} activeOpacity={0.85}>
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

        <TouchableOpacity style={styles.toggleRow} onPress={() => onSetIsRecurring(!notesIsRecurring)} activeOpacity={0.85}>
          <View>
            <Text style={styles.toggleTitle}>Recurring</Text>
            <Text style={styles.toggleHint}>
              All occurrences share one file. No date in the filename — newest notes prepend at the top.
            </Text>
          </View>
          <Ionicons
            name={notesIsRecurring ? 'checkmark-circle' : 'ellipse-outline'}
            color={notesIsRecurring ? Colors.accent : Colors.textTertiary}
            size={22}
          />
        </TouchableOpacity>

        {/* Notes file path */}
        <View style={notePathStyles.block}>
          <View style={notePathStyles.header}>
            <Text style={notePathStyles.label}>Notes file</Text>
            <TouchableOpacity onPress={() => setPathEditOpen((v) => !v)} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}>
              <Text style={notePathStyles.editBtn}>{pathEditOpen ? 'Done' : 'Edit'}</Text>
            </TouchableOpacity>
          </View>
          {!pathEditOpen ? (
            <Text style={notePathStyles.path} numberOfLines={2}>
              {displayPath || 'Resolved automatically at save time'}
            </Text>
          ) : (
            <TextInput
              style={notePathStyles.pathInput}
              value={pathOverride}
              onChangeText={onSetPathOverride}
              placeholder="notes/user@example.com/Context/meetings/..."
              placeholderTextColor={Colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
            />
          )}
        </View>

        {/* Copy settings from a prior meeting */}
        <TouchableOpacity style={notePathStyles.copyBtn} onPress={() => setCopyOpen(true)} activeOpacity={0.8}>
          <Ionicons name="copy-outline" size={15} color={Colors.textTertiary} />
          <Text style={notePathStyles.copyBtnText}>Copy settings from a prior meeting...</Text>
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

      {/* Copy settings modal */}
      <BottomSheet visible={copyOpen} onClose={() => setCopyOpen(false)} title="Copy from prior meeting">
        <View style={copyStyles.container}>
          <View style={copyStyles.searchRow}>
            <Ionicons name="search" size={15} color={Colors.textTertiary} />
            <TextInput
              style={copyStyles.searchInput}
              placeholder="Search by meeting title..."
              placeholderTextColor={Colors.textTertiary}
              value={copyQuery}
              onChangeText={handleCopySearch}
              autoFocus
            />
            {copyLoading && <ActivityIndicator size="small" color={Colors.accent} />}
          </View>

          <FlatList
            data={copyResults}
            keyExtractor={(item) => String(item.id)}
            style={copyStyles.list}
            ListEmptyComponent={
              copyQuery.length >= 2 && !copyLoading ? (
                <Text style={copyStyles.empty}>No meetings with notes found.</Text>
              ) : null
            }
            renderItem={({ item }) => (
              <TouchableOpacity style={copyStyles.result} onPress={() => handleCopyFrom(item)} activeOpacity={0.8}>
                <Text style={copyStyles.resultTitle} numberOfLines={1}>{item.title}</Text>
                <Text style={copyStyles.resultMeta} numberOfLines={1}>
                  {item.starts_on_date}
                  {item.job_context ? ` · ${item.job_context.name}` : ''}
                  {item.project ? ` · ${item.project.title}` : ''}
                  {item.is_one_on_one ? ' · 1-on-1' : ''}
                </Text>
                <Text style={copyStyles.resultPath} numberOfLines={1}>{item.notes_file_path}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      </BottomSheet>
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

const notePathStyles = StyleSheet.create({
  block: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  label: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  editBtn: {
    ...Typography.bodySmall,
    color: Colors.accent,
  },
  path: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    fontFamily: 'monospace',
  },
  pathInput: {
    ...Typography.bodySmall,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: 'monospace',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    paddingVertical: 4,
  },
  copyBtnText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textDecorationLine: 'underline',
  },
});

const copyStyles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    color: Colors.textPrimary,
    paddingVertical: 4,
  },
  list: {
    maxHeight: 320,
  },
  empty: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
  result: {
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  resultTitle: {
    ...Typography.bodySmallMedium,
    color: Colors.textPrimary,
  },
  resultMeta: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  resultPath: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    fontFamily: 'monospace',
    marginTop: 2,
  },
});

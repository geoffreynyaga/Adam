import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Text, TouchableOpacity, View } from 'react-native';

import {
  ApproveSuggestionAPI,
  DismissSuggestionAPI,
  GetMeetingSuggestionsAPI,
  SaveContactAPI,
  UpdateContactEmailAPI,
  type MeetingSuggestion,
  type SavedContact,
} from '@/api/calendar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Colors, Spacing, Typography, Radius } from '@/constants/theme';

import { styles } from '../styles';
import type { DeviceEvent } from '../types';

const POLL_INTERVAL_MS = 6000;
const POLL_MAX_ATTEMPTS = 5;

function extractGoogleDocUrl(text: string): string | null {
  const match = text.match(/https:\/\/docs\.google\.com\/\S+/);
  return match ? match[0].replace(/[)>\].,;]+$/, '') : null;
}

// ─── Attendee list ────────────────────────────────────────────────────────────

type AttendeeStatus = 'confirmed' | 'tentative' | 'declined';

function classifyStatus(raw?: string): AttendeeStatus {
  if (!raw) return 'tentative';
  const s = raw.toLowerCase();
  if (s === 'accepted' || s === 'confirmed') return 'confirmed';
  if (s === 'declined' || s === 'rejected') return 'declined';
  return 'tentative';
}

function AttendeeRow({
  name,
  email,
  status,
  contact,
  contextSlug,
}: {
  name?: string;
  email?: string;
  status?: string;
  contact?: { id: string; full_name: string; handle: string | null; email: string; matched_email: string; is_fuzzy: boolean } | null;
  contextSlug?: string;
}) {
  const display = name || email || 'Unknown';
  const classified = classifyStatus(status);
  const [acting, setActing] = useState(false);
  const [done, setDone] = useState<'saved' | 'updated' | null>(null);
  const [existingName, setExistingName] = useState<string | null>(null);

  const offerableEmail = email || (display.includes('@') ? display : '');
  const hasEmailToOffer = offerableEmail.length > 0;

  async function handleSave() {
    if (acting) return;
    setActing(true);
    try {
      const result = await SaveContactAPI({ full_name: display, email: offerableEmail, context_slug: contextSlug });
      if (result.already_exists) {
        setExistingName(result.full_name);
      }
      setDone('saved');
    } finally {
      setActing(false);
    }
  }

  async function handleUpdate() {
    if (!contact || acting || !hasEmailToOffer) return;
    setActing(true);
    try {
      await UpdateContactEmailAPI(contact.id, offerableEmail);
      setDone('updated');
    } finally {
      setActing(false);
    }
  }

  const isDeclined = classified === 'declined';
  const isTentative = classified === 'tentative';
  const showSetEmail = !!contact && !contact.is_fuzzy && !contact.email && hasEmailToOffer;

  return (
    <View style={[attendeeStyles.row, isDeclined && attendeeStyles.rowDeclined]}>
      <View style={attendeeStyles.info}>
        <View style={attendeeStyles.nameRow}>
          <Text style={[attendeeStyles.name, isTentative && !isDeclined && attendeeStyles.nameTentative]} numberOfLines={1}>
            {display}
          </Text>
          {isDeclined ? (
            <Text style={attendeeStyles.statusBadge}>declined</Text>
          ) : isTentative ? (
            <Text style={attendeeStyles.statusBadge}>?</Text>
          ) : null}
        </View>
        {name && email ? <Text style={attendeeStyles.email} numberOfLines={1}>{email}</Text> : null}

        {/* Exact match — already linked. Offer to set primary email if missing. */}
        {contact && !contact.is_fuzzy && !done ? (
          <View style={attendeeStyles.fuzzyRow}>
            <Text style={attendeeStyles.contactLink}>
              Contact: {contact.full_name}{contact.handle ? ` (@${contact.handle})` : ''}
            </Text>
            {showSetEmail ? (
              <>
                <Text style={attendeeStyles.fuzzyDot}>·</Text>
                <TouchableOpacity onPress={handleUpdate} disabled={acting} activeOpacity={0.7}>
                  <Text style={attendeeStyles.mergeBtn}>{acting ? 'Saving...' : '+ Set email'}</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        ) : null}

        {/* Fuzzy match — offer to merge email */}
        {contact && contact.is_fuzzy && !done ? (
          <View style={attendeeStyles.fuzzyRow}>
            <Text style={attendeeStyles.fuzzyLabel}>{contact.full_name}</Text>
            {hasEmailToOffer ? (
              <>
                <Text style={attendeeStyles.fuzzyDot}>·</Text>
                <TouchableOpacity onPress={handleUpdate} disabled={acting} activeOpacity={0.7}>
                  <Text style={attendeeStyles.mergeBtn}>
                    {acting ? 'Merging...' : `Merge into ${contact.full_name}?`}
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        ) : null}

        {/* No match */}
        {!contact && !done ? (
          <TouchableOpacity onPress={handleSave} disabled={acting} activeOpacity={0.7}>
            <Text style={attendeeStyles.saveBtn}>{acting ? 'Saving...' : '+ Save as contact'}</Text>
          </TouchableOpacity>
        ) : null}

        {done === 'saved' ? (
          <Text style={attendeeStyles.doneText}>
            {existingName ? `Already saved as ${existingName}` : 'Saved'}
          </Text>
        ) : null}
        {done === 'updated' ? <Text style={attendeeStyles.doneText}>Updated</Text> : null}
      </View>
    </View>
  );
}

function AttendeeList({
  attendees,
  counterparties,
  contextSlug,
}: {
  attendees: { email?: string; name?: string; status?: string }[];
  counterparties: NonNullable<DeviceEvent['counterparties']>;
  contextSlug?: string;
}) {
  return (
    <>
      {attendees.map((a, i) => {
        const aEmail = a.email?.toLowerCase() ?? '';
        const aName = a.name?.toLowerCase() ?? '';
        // Pair by matched_email if the backend provided one, otherwise fall
        // back to name when the attendee was matched purely by name (Tier 3).
        const contact = counterparties.find((c) => {
          if (c.matched_email) {
            return c.matched_email === aEmail || c.matched_email === aName;
          }
          return aName !== '' && c.full_name.toLowerCase() === aName;
        }) ?? null;
        return (
          <AttendeeRow
            key={i}
            name={a.name}
            email={a.email}
            status={a.status}
            contact={contact}
            contextSlug={contextSlug}
          />
        );
      })}
    </>
  );
}

// ─── EventDetailSheet ─────────────────────────────────────────────────────────

/**
 * Read-only event detail sheet with Google Doc link, note hand-off,
 * and a live suggestions section that polls after notes are saved.
 */
export function EventDetailSheet({
  event,
  onClose,
  onOpenNotes,
  onSuggestionActioned,
  defaultContextSlug,
}: {
  event: DeviceEvent | null;
  onClose: () => void;
  onOpenNotes: (event: DeviceEvent) => void;
  onSuggestionActioned?: () => void;
  defaultContextSlug?: string;
}) {
  const [suggestions, setSuggestions] = useState<MeetingSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsChecked, setSuggestionsChecked] = useState(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptsRef = useRef(0);

  const backendMeetingId = event?.backendMeetingId ?? null;

  useEffect(() => {
    if (!backendMeetingId) {
      setSuggestions([]);
      setSuggestionsChecked(false);
      return;
    }

    setSuggestionsLoading(true);
    setSuggestionsChecked(false);
    attemptsRef.current = 0;

    const poll = async () => {
      attemptsRef.current += 1;
      try {
        const results = await GetMeetingSuggestionsAPI(backendMeetingId);
        setSuggestions(results);
        if (results.length > 0 || attemptsRef.current >= POLL_MAX_ATTEMPTS) {
          setSuggestionsLoading(false);
          setSuggestionsChecked(true);
          return;
        }
      } catch {
        setSuggestionsLoading(false);
        setSuggestionsChecked(true);
        return;
      }
      if (attemptsRef.current < POLL_MAX_ATTEMPTS) {
        pollRef.current = setTimeout(poll, POLL_INTERVAL_MS);
      } else {
        setSuggestionsLoading(false);
        setSuggestionsChecked(true);
      }
    };

    poll();

    return () => {
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [backendMeetingId]);

  const handleApprove = async (suggestion: MeetingSuggestion) => {
    try {
      const updated = await ApproveSuggestionAPI(suggestion.id);
      setSuggestions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      onSuggestionActioned?.();
    } catch {
      // leave as-is; user can retry
    }
  };

  const handleDismiss = async (suggestion: MeetingSuggestion) => {
    try {
      const updated = await DismissSuggestionAPI(suggestion.id);
      setSuggestions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch {
      // leave as-is
    }
  };

  if (!event) return null;

  const docUrl = event.note ? extractGoogleDocUrl(event.note) : null;
  const descriptionText = event.note
    ? event.note.replace(/https:\/\/docs\.google\.com\/\S+/g, '').trim()
    : null;
  const pendingSuggestions = suggestions.filter((s) => s.status === 'pending');
  const approvedSuggestions = suggestions.filter((s) => s.status === 'approved');

  return (
    <BottomSheet visible={!!event} onClose={onClose} title="Event">
      <View style={styles.sheetContent}>
        <View style={[styles.detailColorBar, { backgroundColor: event.color }]} />
        <Text style={styles.detailTitle}>{event.title}</Text>
        <Text style={styles.detailTime}>
          {event.startTime} - {event.endTime}
        </Text>
        {event.location ? <Text style={styles.detailLocation}>{event.location}</Text> : null}

        {descriptionText ? (
          <View style={styles.attendeeBlock}>
            <Text style={styles.attendeeLabel}>Description</Text>
            <Text style={styles.attendeeText}>{descriptionText}</Text>
          </View>
        ) : null}

        {docUrl ? (
          <TouchableOpacity
            style={detailStyles.docLink}
            onPress={() => Linking.openURL(docUrl)}
            activeOpacity={0.8}
          >
            <Ionicons name="document-text-outline" size={16} color={Colors.accent} />
            <Text style={detailStyles.docLinkText}>Open meeting notes in Google Docs</Text>
            <Ionicons name="open-outline" size={14} color={Colors.textTertiary} />
          </TouchableOpacity>
        ) : null}

        {event.attendeesJson?.length ? (
          <View style={styles.attendeeBlock}>
            <Text style={styles.attendeeLabel}>Attendees</Text>
            <AttendeeList
              attendees={event.attendeesJson}
              counterparties={event.counterparties ?? []}
              contextSlug={event.jobContextSlug ?? defaultContextSlug}
            />
          </View>
        ) : null}

        {event.notesSavedAt ? (
          <View style={styles.attendeeBlock}>
            <Text style={styles.attendeeLabel}>Notes saved</Text>
            <Text style={styles.attendeeText}>{new Date(event.notesSavedAt).toLocaleString()}</Text>
            {event.notesFilePath ? <Text style={styles.detailPath}>{event.notesFilePath}</Text> : null}
          </View>
        ) : null}

        {backendMeetingId ? (
          <View style={detailStyles.suggestionsBlock}>
            <Text style={detailStyles.suggestionsLabel}>Action items</Text>

            {suggestionsLoading && !suggestionsChecked ? (
              <View style={detailStyles.suggestionsLoading}>
                <ActivityIndicator size="small" color={Colors.accent} />
                <Text style={detailStyles.suggestionsLoadingText}>Extracting action items...</Text>
              </View>
            ) : null}

            {suggestionsChecked && suggestions.length === 0 ? (
              <Text style={detailStyles.suggestionsEmpty}>No action items extracted.</Text>
            ) : null}

            {pendingSuggestions.map((s) => (
              <View key={s.id} style={detailStyles.suggestionCard}>
                <Text style={detailStyles.suggestionTitle}>{s.title}</Text>
                {s.description ? (
                  <Text style={detailStyles.suggestionDesc}>{s.description}</Text>
                ) : null}
                <View style={detailStyles.suggestionActions}>
                  <TouchableOpacity
                    style={[detailStyles.actionBtn, detailStyles.approveBtn]}
                    onPress={() => handleApprove(s)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="checkmark" size={14} color={Colors.success} />
                    <Text style={[detailStyles.actionBtnText, { color: Colors.success }]}>Add task</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[detailStyles.actionBtn, detailStyles.dismissBtn]}
                    onPress={() => handleDismiss(s)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="close" size={14} color={Colors.textTertiary} />
                    <Text style={[detailStyles.actionBtnText, { color: Colors.textTertiary }]}>Dismiss</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {approvedSuggestions.map((s) => (
              <View key={s.id} style={[detailStyles.suggestionCard, detailStyles.suggestionApproved]}>
                <Ionicons name="checkmark-circle" size={14} color={Colors.success} style={{ marginBottom: 2 }} />
                <Text style={[detailStyles.suggestionTitle, { color: Colors.textSecondary }]}>{s.title}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Button
          label={event.notesSavedAt ? 'Edit notes' : 'Add notes'}
          onPress={() => onOpenNotes(event)}
          fullWidth
          style={{ marginTop: Spacing.xl }}
        />
        <Button
          label="Close"
          variant="secondary"
          onPress={onClose}
          fullWidth
          style={{ marginTop: Spacing.md }}
        />
      </View>
    </BottomSheet>
  );
}

import { StyleSheet } from 'react-native';

const detailStyles = StyleSheet.create({
  docLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
    alignSelf: 'flex-start',
  },
  docLinkText: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
    flex: 1,
  },
  suggestionsBlock: {
    marginTop: Spacing.xl,
  },
  suggestionsLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  suggestionsLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  suggestionsLoadingText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  suggestionsEmpty: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    fontStyle: 'italic',
  },
  suggestionCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  suggestionApproved: {
    backgroundColor: Colors.successLight,
    borderColor: '#BBF7D0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  suggestionTitle: {
    ...Typography.bodySmallMedium,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  suggestionDesc: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  suggestionActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  approveBtn: {
    borderColor: Colors.success,
    backgroundColor: Colors.successLight,
  },
  dismissBtn: {
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  actionBtnText: {
    ...Typography.labelSmall,
  },
});

const attendeeStyles = StyleSheet.create({
  row: {
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  rowDeclined: {
    opacity: 0.4,
  },
  info: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  name: {
    ...Typography.bodySmallMedium,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  nameTentative: {
    color: Colors.textSecondary,
  },
  statusBadge: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
    textTransform: 'uppercase',
  },
  email: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 1,
  },
  contactLink: {
    ...Typography.bodySmall,
    color: Colors.accent,
    marginTop: 2,
  },
  saveBtn: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  fuzzyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  fuzzyLabel: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
  },
  fuzzyDot: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  mergeBtn: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textDecorationLine: 'underline',
  },
  doneText: {
    ...Typography.bodySmall,
    color: Colors.success,
    marginTop: 2,
  },
});

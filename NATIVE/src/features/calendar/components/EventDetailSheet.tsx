import React from 'react';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Spacing } from '@/constants/theme';

import { styles } from '../styles';
import type { DeviceEvent } from '../types';

/**
 * Read-only event detail sheet with a hand-off into note capture.
 */
export function EventDetailSheet({
  event,
  onClose,
  onOpenNotes,
}: {
  event: DeviceEvent | null;
  onClose: () => void;
  onOpenNotes: (event: DeviceEvent) => void;
}) {
  if (!event) return null;

  return (
    <BottomSheet visible={!!event} onClose={onClose} title="Event">
      <View style={styles.sheetContent}>
        <View style={[styles.detailColorBar, { backgroundColor: event.color }]} />
        <Text style={styles.detailTitle}>{event.title}</Text>
        <Text style={styles.detailTime}>
          {event.startTime} - {event.endTime}
        </Text>
        {event.location ? <Text style={styles.detailLocation}>{event.location}</Text> : null}
        {event.note ? <Text style={styles.detailNote}>{event.note}</Text> : null}
        {event.attendeeNames.length ? (
          <View style={styles.attendeeBlock}>
            <Text style={styles.attendeeLabel}>Attendees</Text>
            <Text style={styles.attendeeText}>{event.attendeeNames.join(', ')}</Text>
          </View>
        ) : null}
        {event.notesSavedAt ? (
          <View style={styles.attendeeBlock}>
            <Text style={styles.attendeeLabel}>Saved notes</Text>
            <Text style={styles.attendeeText}>{new Date(event.notesSavedAt).toLocaleString()}</Text>
            {event.notesFilePath ? <Text style={styles.detailPath}>{event.notesFilePath}</Text> : null}
          </View>
        ) : null}
        <Button
          label="Add notes"
          onPress={() => onOpenNotes(event)}
          fullWidth
          style={{ marginTop: Spacing.xl }}
        />
        <Button
          label="Close"
          variant="secondary"
          onPress={onClose}
          fullWidth
          style={{ marginTop: Spacing.xxl }}
        />
      </View>
    </BottomSheet>
  );
}

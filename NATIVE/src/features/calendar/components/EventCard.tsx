import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { styles } from '../styles';
import type { DeviceEvent } from '../types';

/**
 * Compact event card used in agenda and week lists.
 * Cards with saved notes render smaller with a distinct background.
 */
export function EventCard({ event }: { event: DeviceEvent }) {
  const isDeadline = event.type === 'deadline';
  const hasNotes = !!event.notesSavedAt;

  return (
    <View style={[styles.eventCard, hasNotes && styles.eventCardNoted]}>
      <View style={[styles.eventBody, hasNotes && styles.eventBodyNoted]}>
        <View style={styles.eventHeaderRow}>
          <View style={styles.eventTitleRow}>
            <View style={[styles.eventAccentDot, { backgroundColor: event.color }]} />
            <Text style={[styles.eventTitle, hasNotes && styles.eventTitleNoted]} numberOfLines={1}>
              {event.title}
            </Text>
          </View>
          {hasNotes ? (
            <View style={styles.eventNotedBadge}>
              <Ionicons name="checkmark-circle" size={13} color={Colors.success} />
              <Text style={styles.eventNotedBadgeText}>Notes saved</Text>
            </View>
          ) : (
            <View style={[styles.eventTypeBadge, { backgroundColor: `${event.color}18` }]}>
              <Text style={[styles.eventTypeText, { color: event.color }]}>
                {event.type.replace('_', ' ')}
              </Text>
            </View>
          )}
        </View>
        {!hasNotes && (
          <Text style={styles.eventTime}>
            {isDeadline ? `Due ${event.startTime}` : `${event.startTime} - ${event.endTime}`}
          </Text>
        )}
        {hasNotes && (
          <Text style={styles.eventTimeNoted}>
            {isDeadline ? `Due ${event.startTime}` : `${event.startTime} - ${event.endTime}`}
          </Text>
        )}
        {event.location && !hasNotes ? <Text style={styles.eventLocation}>{event.location}</Text> : null}
        {event.note && !hasNotes ? <Text style={styles.eventNote}>{event.note}</Text> : null}
      </View>
    </View>
  );
}

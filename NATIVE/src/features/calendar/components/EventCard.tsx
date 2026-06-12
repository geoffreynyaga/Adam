import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { styles } from '../styles';
import type { DeviceEvent } from '../types';

/**
 * Compact event card used in agenda and week lists.
 * Cards explicitly marked done render smaller with a distinct background.
 */
export function EventCard({ event }: { event: DeviceEvent }) {
  const isDeadline = event.type === 'deadline';
  const isDone = !!event.isDone;

  return (
    <View style={[styles.eventCard, isDone && styles.eventCardNoted]}>
      <View style={[styles.eventBody, isDone && styles.eventBodyNoted]}>
        <View style={styles.eventHeaderRow}>
          <View style={styles.eventTitleRow}>
            <Text style={[styles.eventTitle, isDone && styles.eventTitleNoted]} numberOfLines={1}>
              {event.title}
            </Text>
          </View>
          {isDone ? (
            <View style={styles.eventNotedBadge}>
              <Ionicons name="checkmark-circle" size={13} color={Colors.success} />
              <Text style={styles.eventNotedBadgeText}>Done</Text>
            </View>
          ) : (
            <View style={[styles.eventTypeBadge, { backgroundColor: `${event.color}18` }]}>
              <Text style={[styles.eventTypeText, { color: event.color }]}>
                {event.type.replace('_', ' ')}
              </Text>
            </View>
          )}
        </View>
        {!isDone && (
          <Text style={styles.eventTime}>
            {isDeadline ? `Due ${event.startTime}` : `${event.startTime} - ${event.endTime}`}
          </Text>
        )}
        {isDone && (
          <Text style={styles.eventTimeNoted}>
            {isDeadline ? `Due ${event.startTime}` : `${event.startTime} - ${event.endTime}`}
          </Text>
        )}
        {event.location && !isDone ? <Text style={styles.eventLocation}>{event.location}</Text> : null}
        {event.note && !isDone ? <Text style={styles.eventNote}>{event.note}</Text> : null}
      </View>
    </View>
  );
}

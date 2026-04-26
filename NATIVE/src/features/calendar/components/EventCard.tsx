import React from 'react';
import { Text, View } from 'react-native';

import { styles } from '../styles';
import type { DeviceEvent } from '../types';

/**
 * Compact event card used in agenda and week lists.
 */
export function EventCard({ event }: { event: DeviceEvent }) {
  const isDeadline = event.type === 'deadline';

  return (
    <View style={styles.eventCard}>
      <View style={styles.eventBody}>
        <View style={styles.eventHeaderRow}>
          <View style={styles.eventTitleRow}>
            <View style={[styles.eventAccentDot, { backgroundColor: event.color }]} />
            <Text style={styles.eventTitle}>{event.title}</Text>
          </View>
          <View style={[styles.eventTypeBadge, { backgroundColor: `${event.color}18` }]}>
            <Text style={[styles.eventTypeText, { color: event.color }]}>
              {event.type.replace('_', ' ')}
            </Text>
          </View>
        </View>
        <Text style={styles.eventTime}>
          {isDeadline ? `Due ${event.startTime}` : `${event.startTime} - ${event.endTime}`}
        </Text>
        {event.location ? <Text style={styles.eventLocation}>{event.location}</Text> : null}
        {event.note ? <Text style={styles.eventNote}>{event.note}</Text> : null}
      </View>
    </View>
  );
}

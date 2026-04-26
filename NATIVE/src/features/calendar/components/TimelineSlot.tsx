import React from 'react';
import { Text, View } from 'react-native';

import { styles } from '../styles';
import type { DeviceEvent } from '../types';

/**
 * Timeline row for the day view.
 */
export function TimelineSlot({ hour, events }: { hour: number; events: DeviceEvent[] }) {
  const label =
    hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;

  return (
    <View style={styles.timeSlot}>
      <Text style={styles.timeLabel}>{label}</Text>
      <View style={styles.timeSlotContent}>
        <View style={styles.timeSlotLine} />
        {events.map((event) => (
          <View key={event.id} style={[styles.timeBlock, { backgroundColor: `${event.color}20` }]}>
            <Text style={[styles.timeBlockTitle, { color: event.color }]}>{event.title}</Text>
            <Text style={[styles.timeBlockTime, { color: event.color }]}>
              {event.startTime} - {event.endTime}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/theme';

import { styles } from '../styles';
import type { DeviceCalendarSummary } from '../types';

/**
 * Bottom sheet for choosing which device calendars ADAM should read.
 */
export function CalendarPickerSheet({
  visible,
  hasSelection,
  selectedCalendarIds,
  draftCalendarIds,
  calendars,
  isSaving,
  onClose,
  onToggleCalendar,
  onSave,
}: {
  visible: boolean;
  hasSelection: boolean;
  selectedCalendarIds: string[];
  draftCalendarIds: string[];
  calendars: DeviceCalendarSummary[];
  isSaving: boolean;
  onClose: () => void;
  onToggleCalendar: (id: string) => void;
  onSave: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Choose calendars"
    >
      <View style={styles.sheetContent}>
        <Text style={styles.sheetDescription}>
          ADAM reads only the calendars you select here.
        </Text>
        {calendars.map((calendar) => {
          const isSelected = draftCalendarIds.includes(calendar.id);

          return (
            <TouchableOpacity
              key={calendar.id}
              style={[styles.calendarRow, isSelected && styles.calendarRowSelected]}
              onPress={() => onToggleCalendar(calendar.id)}
              activeOpacity={0.85}
            >
              <View style={styles.calendarRowMain}>
                <View style={[styles.calendarSwatch, { backgroundColor: calendar.color }]} />
                <View style={styles.calendarRowText}>
                  <Text style={styles.calendarRowTitle}>{calendar.title}</Text>
                  <Text style={styles.calendarRowMeta}>{calendar.source}</Text>
                </View>
              </View>
              <Ionicons
                name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                color={isSelected ? Colors.accent : Colors.textTertiary}
                size={22}
              />
            </TouchableOpacity>
          );
        })}
        <Button
          label="Save selection"
          onPress={onSave}
          disabled={!draftCalendarIds.length}
          loading={isSaving}
          fullWidth
          style={styles.saveButton}
        />
      </View>
    </BottomSheet>
  );
}

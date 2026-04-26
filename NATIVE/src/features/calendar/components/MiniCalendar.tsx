import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { styles } from '../styles';
import { DAYS_SHORT, MONTH_LABELS, dateStr } from '../utils';
import type { DeviceEvent } from '../types';

/**
 * Small month grid used by agenda and week views.
 */
export function MiniCalendar({
  year,
  month,
  dates,
  selectedDate,
  eventsByDate,
  onSelectDate,
  onPreviousMonth,
  onNextMonth,
}: {
  year: number;
  month: number;
  dates: Date[];
  selectedDate: string;
  eventsByDate: Record<string, DeviceEvent[]>;
  onSelectDate: (value: string) => void;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}) {
  return (
    <View style={styles.miniCalendar}>
      <View style={styles.calNav}>
        <TouchableOpacity
          onPress={onPreviousMonth}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" color="#6B7280" size={18} />
        </TouchableOpacity>
        <Text style={styles.calNavLabel}>
          {MONTH_LABELS[month]} {year}
        </Text>
        <TouchableOpacity
          onPress={onNextMonth}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-forward" color="#6B7280" size={18} />
        </TouchableOpacity>
      </View>

      <View style={styles.calGrid}>
        {DAYS_SHORT.map((day) => (
          <Text key={day} style={styles.calDayLabel}>{day}</Text>
        ))}
        {dates.map((date, index) => {
          const value = dateStr(date);
          const isSelected = value === selectedDate;
          const hasEvents = value && eventsByDate[value]?.length > 0;
          const isEmpty = !date.getFullYear();

          return (
            <TouchableOpacity
              key={index}
              style={[styles.calCell, isSelected && styles.calCellSelected]}
              onPress={() => !isEmpty && onSelectDate(value)}
              disabled={isEmpty}
              activeOpacity={0.7}
            >
              {!isEmpty ? (
                <>
                  <Text
                    style={[
                      styles.calCellText,
                      isSelected && styles.calCellTextSelected,
                    ]}
                  >
                    {date.getDate()}
                  </Text>
                  {hasEvents ? (
                    <View style={[styles.calDot, isSelected && styles.calDotSelected]} />
                  ) : null}
                </>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

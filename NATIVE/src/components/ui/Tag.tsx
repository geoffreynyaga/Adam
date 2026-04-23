import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';

import React from 'react';

interface TagProps {
  label: string;
  color?: string;
  bgColor?: string;
  style?: ViewStyle;
  size?: 'sm' | 'md';
}

export function Tag({
  label,
  color = Colors.textSecondary,
  bgColor = Colors.surfaceElevated,
  style,
  size = 'sm',
}: TagProps) {
  return (
    <View
      style={[
        styles.tag,
        size === 'sm' ? styles.tagSm : styles.tagMd,
        { backgroundColor: bgColor },
        style,
      ]}
    >
      <Text
        style={[
          styles.text,
          size === 'sm' ? styles.textSm : styles.textMd,
          { color },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  tagSm: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  tagMd: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  text: {
    ...Typography.labelSmall,
  },
  textSm: {
    fontSize: 11,
  },
  textMd: {
    fontSize: 12,
  },
});

import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import React, { useEffect, useRef } from 'react';

interface Segment {
  key: string;
  label: string;
}

interface SegmentedControlProps {
  segments: Segment[];
  selectedKey: string;
  onChange: (key: string) => void;
  style?: ViewStyle;
}

export function SegmentedControl({
  segments,
  selectedKey,
  onChange,
  style,
}: SegmentedControlProps) {
  const selectedIndex = segments.findIndex((s) => s.key === selectedKey);
  const translateX = useRef(new Animated.Value(selectedIndex)).current;

  useEffect(() => {
    Animated.spring(translateX, {
      toValue: selectedIndex,
      useNativeDriver: true,
      speed: 30,
      bounciness: 0,
    }).start();
  }, [selectedIndex]);

  const segmentWidth = 100 / segments.length;

  return (
    <View style={[styles.container, style]}>
      <Animated.View
        style={[
          styles.indicator,
          {
            width: `${segmentWidth}%`,
            transform: [
              {
                translateX: translateX.interpolate({
                  inputRange: segments.map((_, i) => i),
                  outputRange: segments.map((_, i) => 0),
                }),
              },
            ],
            left: `${selectedIndex * segmentWidth}%`,
          },
        ]}
      />
      {segments.map((seg) => (
        <TouchableOpacity
          key={seg.key}
          style={styles.segment}
          onPress={() => onChange(seg.key)}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.label,
              seg.key === selectedKey && styles.labelActive,
            ]}
          >
            {seg.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.lg,
    padding: 3,
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    ...{
      shadowColor: '#1A1916',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.06,
      shadowRadius: 3,
      elevation: 2,
    },
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    zIndex: 1,
  },
  label: {
    ...Typography.bodySmallMedium,
    color: Colors.textTertiary,
  },
  labelActive: {
    color: Colors.textPrimary,
    fontFamily: Typography.semiBold,
  },
});

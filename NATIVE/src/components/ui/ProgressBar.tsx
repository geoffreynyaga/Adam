import { Animated, StyleSheet, View, ViewStyle } from 'react-native';
import { Colors, Radius } from '@/constants/theme';
import React, { useEffect, useRef } from 'react';

interface ProgressBarProps {
  progress: number; // 0 to 1
  color?: string;
  trackColor?: string;
  height?: number;
  style?: ViewStyle;
  animated?: boolean;
}

export function ProgressBar({
  progress,
  color = Colors.accent,
  trackColor = Colors.surfaceElevated,
  height = 6,
  style,
  animated = true,
}: ProgressBarProps) {
  const width = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (animated) {
      Animated.spring(width, {
        toValue: Math.min(Math.max(progress, 0), 1),
        useNativeDriver: false,
        speed: 6,
        bounciness: 0,
      }).start();
    } else {
      width.setValue(Math.min(Math.max(progress, 0), 1));
    }
  }, [progress]);

  return (
    <View style={[styles.track, { backgroundColor: trackColor, height, borderRadius: height }, style]}>
      <Animated.View
        style={[
          styles.fill,
          {
            backgroundColor: color,
            height,
            borderRadius: height,
            width: width.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', '100%'],
            }),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {},
});

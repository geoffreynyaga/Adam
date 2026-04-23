import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import React, { useRef, useState } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface FABAction {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}

interface FABProps {
  actions: FABAction[];
}

export function FAB({ actions }: FABProps) {
  const [open, setOpen] = useState(false);
  const rotation = useRef(new Animated.Value(0)).current;
  const itemsOpacity = useRef(new Animated.Value(0)).current;
  const itemsScale = useRef(new Animated.Value(0.8)).current;
  const insets = useSafeAreaInsets();

  const toggle = () => {
    const toValue = open ? 0 : 1;
    setOpen(!open);

    Animated.parallel([
      Animated.spring(rotation, {
        toValue,
        useNativeDriver: true,
        speed: 30,
        bounciness: 2,
      }),
      Animated.spring(itemsOpacity, {
        toValue,
        useNativeDriver: true,
        speed: 25,
        bounciness: 0,
      }),
      Animated.spring(itemsScale, {
        toValue: toValue === 1 ? 1 : 0.8,
        useNativeDriver: true,
        speed: 25,
        bounciness: 2,
      }),
    ]).start();
  };

  const rotateInterpolate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  return (
    <>
      {open && (
        <TouchableWithoutFeedback onPress={toggle}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>
      )}

      <View style={[styles.container, { bottom: insets.bottom + Spacing.xl }]}>
        {/* Actions */}
        <Animated.View
          style={[
            styles.actionsContainer,
            { opacity: itemsOpacity, transform: [{ scale: itemsScale }] },
            !open && styles.hidden,
          ]}
          pointerEvents={open ? 'auto' : 'none'}
        >
          {actions.map((action) => (
            <TouchableOpacity
              key={action.label}
              style={styles.actionRow}
              onPress={() => {
                toggle();
                action.onPress();
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.actionLabel}>{action.label}</Text>
              <View style={styles.actionIcon}>
                <Ionicons name={action.icon} color={Colors.textPrimary} size={18} />
              </View>
            </TouchableOpacity>
          ))}
        </Animated.View>

        {/* Main FAB */}
        <TouchableOpacity
          onPress={toggle}
          activeOpacity={0.9}
          style={styles.fab}
        >
          <Animated.View style={{ transform: [{ rotate: rotateInterpolate }] }}>
            <Ionicons name="add" color={Colors.white} size={24} />
          </Animated.View>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: Spacing.xl,
    alignItems: 'flex-end',
    zIndex: 100,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.accent,
  },
  actionsContainer: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  hidden: {
    pointerEvents: 'none',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    justifyContent: 'flex-end',
  },
  actionLabel: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    ...{
      shadowColor: '#1A1916',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 2,
    },
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...{
      shadowColor: '#1A1916',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 6,
      elevation: 2,
    },
  },
});

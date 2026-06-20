import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import type { CaptureOutboxItem } from '@/lib/captureOutbox';

interface CaptureOutboxCardProps<TPayload> {
  items: CaptureOutboxItem<TPayload>[];
  label: string;
  onRetry: (item: CaptureOutboxItem<TPayload>) => void;
  onDismiss: (id: string) => void;
}

function IndeterminateBar() {
  const translate = useRef(new Animated.Value(-1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(translate, {
        toValue: 1,
        duration: 1300,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [translate]);

  return (
    <View style={styles.track}>
      <Animated.View
        style={[
          styles.fill,
          {
            transform: [
              {
                translateX: translate.interpolate({
                  inputRange: [-1, 1],
                  outputRange: [-160, 320],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

export function CaptureOutboxCard<TPayload>({
  items,
  label,
  onRetry,
  onDismiss,
}: CaptureOutboxCardProps<TPayload>) {
  if (items.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {items.map((item) => {
        const failed = item.status === 'failed';
        return (
          <View key={item.id} style={[styles.card, failed && styles.cardFailed]}>
            <View style={styles.row}>
              <View style={styles.textCol}>
                <Text style={styles.label}>{failed ? `${label} failed` : `${label} processing`}</Text>
                <Text style={styles.raw} numberOfLines={1}>{item.raw}</Text>
                {item.error ? <Text style={styles.error}>{item.error}</Text> : null}
              </View>
              {failed ? (
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.retryButton} onPress={() => onRetry(item)}>
                    <Text style={styles.retryText}>Repost</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => onDismiss(item.id)}>
                    <Text style={styles.clearText}>Clear</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
            {!failed ? <IndeterminateBar /> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
    backgroundColor: Colors.white,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.accentLight,
    backgroundColor: Colors.white,
    padding: Spacing.md,
  },
  cardFailed: {
    borderColor: Colors.error,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
    textTransform: 'uppercase',
  },
  raw: {
    ...Typography.bodySmall,
    color: Colors.textPrimary,
    marginTop: 2,
  },
  error: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: 4,
  },
  actions: {
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  retryButton: {
    borderRadius: Radius.md,
    backgroundColor: Colors.textPrimary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  retryText: {
    ...Typography.labelSmall,
    color: Colors.white,
  },
  clearText: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
  },
  track: {
    height: 4,
    borderRadius: 4,
    backgroundColor: Colors.accentMuted,
    overflow: 'hidden',
    marginTop: Spacing.sm,
  },
  fill: {
    width: 120,
    height: 4,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
});

import { useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  AppState,
  Easing,
  InteractionManager,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Colors, Spacing, Typography } from '@/constants/theme';

import { useFinanceVoiceCapture } from './useFinanceVoiceCapture';
import type { BatchCaptureResult } from '@/api/finance';

interface Props {
  visible: boolean;
  onClose: () => void;
  cycleId?: number;
}

function buildSummary(result: BatchCaptureResult): string {
  const { saved_count, review_count, duplicate_count, failed_count } = result.summary;
  const parts: string[] = [];

  if (saved_count) {
    const noun = saved_count === 1 ? 'transaction' : 'transactions';
    parts.push(`Saved ${saved_count} ${noun}.`);
  } else {
    parts.push('Nothing saved.');
  }
  if (review_count) {
    const noun = review_count === 1 ? 'item needs' : 'items need';
    parts.push(`${review_count} ${noun} review.`);
  }
  if (duplicate_count) {
    parts.push(`${duplicate_count} duplicate${duplicate_count === 1 ? '' : 's'} found.`);
  }
  if (failed_count) {
    parts.push(`${failed_count} could not be captured.`);
  }

  return parts.join(' ');
}

export function FinanceVoiceDrawer({ visible, onClose, cycleId }: Props) {
  const { height } = useWindowDimensions();
  const qc = useQueryClient();
  const { status, interim, final, error, result, start, stop, reset } =
    useFinanceVoiceCapture(cycleId);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      autoStartedRef.current = false;
      return;
    }
    if (autoStartedRef.current) return;

    autoStartedRef.current = true;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const startWhenReady = () => {
      if (cancelled) return;
      InteractionManager.runAfterInteractions(() => {
        timeout = setTimeout(() => {
          if (!cancelled) start();
        }, 900);
      });
    };

    if (AppState.currentState === 'active') {
      startWhenReady();
    } else {
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          sub.remove();
          startWhenReady();
        }
      });
      return () => {
        cancelled = true;
        if (timeout) clearTimeout(timeout);
        sub.remove();
      };
    }

    return () => {
      cancelled = true;
      if (timeout) clearTimeout(timeout);
    };
  }, [visible, start]);

  useEffect(() => {
    if (status !== 'sent') return;
    qc.invalidateQueries({ queryKey: ['finance'] });
    const timeout = setTimeout(() => {
      reset();
      onClose();
    }, 2000);
    return () => clearTimeout(timeout);
  }, [status, qc, reset, onClose]);

  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (status === 'listening') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1.3,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 1,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ).start();
    } else {
      pulse.stopAnimation();
      pulse.setValue(1);
    }
  }, [status, pulse]);

  const handleClose = useCallback(() => {
    if (status === 'listening') stop();
    reset();
    onClose();
  }, [status, stop, reset, onClose]);

  const statusLabel =
    status === 'starting'
      ? 'Preparing microphone...'
      : status === 'listening'
        ? 'Listening...'
        : status === 'sending'
          ? 'Saving money events...'
          : status === 'sent'
            ? (result ? buildSummary(result) : 'Saved')
            : status === 'failed'
              ? 'Could not capture'
              : '';

  const transcript = final || interim;
  const snapHeight = Math.round(height * 0.5);

  return (
    <BottomSheet visible={visible} onClose={handleClose} snapHeight={snapHeight}>
      <View style={styles.content}>
        <Animated.View
          style={[
            styles.pulseRing,
            {
              transform: [{ scale: pulse }],
              opacity: status === 'listening' ? 0.2 : 0,
            },
          ]}
        />
        <View style={[styles.micCircle, status === 'listening' && styles.micCircleActive]}>
          <Ionicons
            name={status === 'listening' ? 'mic' : 'mic-outline'}
            size={36}
            color={status === 'listening' ? Colors.white : Colors.textTertiary}
          />
        </View>
        <Text style={styles.statusLabel}>{statusLabel}</Text>
        {transcript ? <Text style={styles.transcript}>{transcript}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {status === 'sent' || status === 'failed' ? (
          <TouchableOpacity style={styles.doneButton} onPress={handleClose}>
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
    gap: Spacing.lg,
  },
  pulseRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: Colors.accent,
  },
  micCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleActive: {
    backgroundColor: Colors.accent,
  },
  statusLabel: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  transcript: {
    ...Typography.body,
    color: Colors.textPrimary,
    paddingHorizontal: Spacing.lg,
    textAlign: 'center',
  },
  error: {
    ...Typography.bodySmall,
    color: Colors.error,
    paddingHorizontal: Spacing.lg,
    textAlign: 'center',
  },
  doneButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  doneText: {
    ...Typography.body,
    color: Colors.accent,
  },
});

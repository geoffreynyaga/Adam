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

import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { clearPendingCapture } from '@/lib/captureOutbox';

import { useFinanceVoiceCapture } from './useFinanceVoiceCapture';
import type { BatchCaptureResult } from '@/api/finance';

interface Props {
  visible: boolean;
  onClose: () => void;
  cycleId?: number;
  // Text Siri dictated. When set, submit it directly and skip the mic.
  prefillText?: string | null;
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

export function FinanceVoiceDrawer({ visible, onClose, cycleId, prefillText }: Props) {
  const { height } = useWindowDimensions();
  const qc = useQueryClient();
  const { status, interim, final, error, result, speaking, start, stop, reset, retry, submitText } =
    useFinanceVoiceCapture(cycleId);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      autoStartedRef.current = false;
      return;
    }
    if (autoStartedRef.current) return;

    autoStartedRef.current = true;

    if (prefillText) {
      submitText(prefillText);
      return;
    }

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
  }, [visible, start, prefillText, submitText]);

  // Refresh finance data as soon as the batch lands.
  useEffect(() => {
    if (status !== 'sent') return;
    qc.invalidateQueries({ queryKey: ['finance'] });
  }, [status, qc]);

  // Hold the drawer open until the spoken response has finished, then close.
  // `speaking` is false when there was no spoken_response or TTS already ended.
  useEffect(() => {
    if (status !== 'sent' || speaking) return;
    const timeout = setTimeout(() => {
      reset();
      onClose();
    }, 800);
    return () => clearTimeout(timeout);
  }, [status, speaking, reset, onClose]);

  // Three concentric ripples expanding outward while listening.
  const ripples = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    if (status !== 'listening') {
      ripples.forEach((r) => {
        r.stopAnimation();
        r.setValue(0);
      });
      return;
    }

    const loops = ripples.map((r, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 600),
          Animated.timing(r, {
            toValue: 1,
            duration: 1800,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [status, ripples]);

  const savingBar = useRef(new Animated.Value(-1)).current;
  useEffect(() => {
    if (status !== 'sending') {
      savingBar.stopAnimation();
      savingBar.setValue(-1);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(savingBar, {
        toValue: 1,
        duration: 1300,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [savingBar, status]);

  const handleClose = useCallback(() => {
    if (status === 'listening') stop();
    if (status === 'failed') void clearPendingCapture('voiceFinanceCapturePending');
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

  // Only show the live transcript while capturing. Once we are sending or done
  // we clear it and let the status label carry the saving/summary state.
  const capturing = status === 'starting' || status === 'listening';
  const transcript = capturing ? interim || final : '';
  const listening = status === 'listening';
  const snapHeight = Math.round(height * 0.5);

  return (
    <BottomSheet visible={visible} onClose={handleClose} snapHeight={snapHeight}>
      <View style={styles.content}>
        <View style={styles.rippleWrap}>
          {ripples.map((r, i) => (
            <Animated.View
              key={i}
              style={[
                styles.ripple,
                {
                  opacity: listening
                    ? r.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] })
                    : 0,
                  transform: [
                    { scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.6] }) },
                  ],
                },
              ]}
            />
          ))}
          <Ionicons
            name={listening ? 'mic' : 'mic-outline'}
            color={listening ? Colors.accent : Colors.textTertiary}
            size={28}
          />
        </View>
        <Text style={styles.statusLabel}>{statusLabel}</Text>
        {status === 'sending' ? (
          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  transform: [
                    {
                      translateX: savingBar.interpolate({
                        inputRange: [-1, 1],
                        outputRange: [-140, 260],
                      }),
                    },
                  ],
                },
              ]}
            />
          </View>
        ) : null}
        {transcript ? <Text style={styles.transcript}>{transcript}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {listening ? (
          <TouchableOpacity style={styles.doneButton} onPress={stop}>
            <Text style={styles.doneText}>Done talking</Text>
          </TouchableOpacity>
        ) : null}
        {status === 'failed' ? (
          <View style={styles.failedActions}>
            <TouchableOpacity style={styles.retryButton} onPress={retry}>
              <Text style={styles.retryText}>Repost</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.doneButton} onPress={handleClose}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
        ) : status === 'sent' ? (
          <TouchableOpacity style={styles.doneButton} onPress={handleClose}>
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const RIPPLE_SIZE = 140;

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
    gap: Spacing.lg,
  },
  rippleWrap: {
    width: RIPPLE_SIZE,
    height: RIPPLE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ripple: {
    position: 'absolute',
    width: RIPPLE_SIZE,
    height: RIPPLE_SIZE,
    borderRadius: RIPPLE_SIZE / 2,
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
  failedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  retryButton: {
    borderRadius: 999,
    backgroundColor: Colors.textPrimary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  retryText: {
    ...Typography.body,
    color: Colors.white,
  },
  doneText: {
    ...Typography.body,
    color: Colors.accent,
  },
  progressTrack: {
    width: 180,
    height: 4,
    borderRadius: 4,
    backgroundColor: Colors.accentMuted,
    overflow: 'hidden',
  },
  progressFill: {
    width: 90,
    height: 4,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
});

import { useEffect, useRef } from 'react';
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

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { clearPendingCapture } from '@/lib/captureOutbox';

import { useVoiceCapture } from './useVoiceCapture';
import { useVoiceContext } from './VoiceContext';

export function VoiceDrawer() {
  const { height } = useWindowDimensions();
  const { showVoice, dismissVoice, voicePrefill } = useVoiceContext();
  const { status, interim, final, error, start, stop, submitText, retry } = useVoiceCapture();
  const autoStartedRef = useRef(false);

  // When the drawer opens: if Siri already dictated the text, submit it
  // directly and skip the mic; otherwise auto-start the mic.
  useEffect(() => {
    if (!showVoice) {
      autoStartedRef.current = false;
      return;
    }
    if (autoStartedRef.current) return;

    autoStartedRef.current = true;

    if (voicePrefill) {
      submitText(voicePrefill);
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
  }, [showVoice, start, voicePrefill, submitText]);

  useEffect(() => {
    if (status !== 'sent') return;
    const timeout = setTimeout(() => {
      dismissVoice();
    }, 900);
    return () => clearTimeout(timeout);
  }, [dismissVoice, status]);

  // Pulsing ring animation while listening.
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (status === 'listening') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.3, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulse.stopAnimation();
      pulse.setValue(1);
    }
  }, [status, pulse]);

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

  function handleClose() {
    if (status === 'listening') stop();
    if (status === 'failed') void clearPendingCapture('voiceTaskCapturePending');
    dismissVoice();
  }

  const statusLabel =
    status === 'starting' ? 'Preparing microphone...'
    : status === 'listening' ? 'Listening...'
    : status === 'sending'  ? 'Saving...'
    : status === 'sent'     ? 'Saved'
    : status === 'failed'   ? 'Could not capture'
    : '';

  const transcript = final || interim;
  const snapHeight = Math.round(height * 0.5);

  return (
    <BottomSheet visible={showVoice} onClose={handleClose} snapHeight={snapHeight}>
      <View style={styles.content}>
        <Animated.View style={[styles.pulseRing, { transform: [{ scale: pulse }], opacity: status === 'listening' ? 0.2 : 0 }]} />
        <View style={[styles.micCircle, status === 'listening' && styles.micCircleActive]}>
          <Ionicons
            name={status === 'listening' ? 'mic' : 'mic-outline'}
            size={36}
            color={status === 'listening' ? Colors.white : Colors.textTertiary}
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

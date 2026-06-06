// Deep-link target for the Siri App Intent (native:///voice-capture).
// Mounts -> immediately starts the recognizer, no taps. Reuses the same
// useVoiceCapture hook the temp button used, so the trigger (Siri vs button)
// stays decoupled from capture.
import { useEffect } from 'react';

import { ActivityIndicator, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import { Colors, Spacing, Typography } from '@/constants/theme';
import { useVoiceCapture } from '@/features/voice/useVoiceCapture';

export default function VoiceCaptureScreen() {
  const { status, interim, final, error, start } = useVoiceCapture();

  useEffect(() => {
    // Auto-start the instant this route mounts (cold launch or warm foreground
    // both land here via expo-router's deep-link handling).
    start();
  }, [start]);

  const heading =
    status === 'sending'
      ? 'Saving...'
      : status === 'sent'
        ? 'Saved'
        : status === 'failed'
          ? 'Could not capture'
          : 'Listening...';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {status === 'listening' || status === 'sending' ? (
          <ActivityIndicator color={Colors.accent} />
        ) : null}
        <Text style={styles.heading}>{heading}</Text>
        <Text style={styles.transcript}>{final || interim || 'Say your note'}</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  content: { flex: 1, padding: Spacing.lg, gap: Spacing.md, justifyContent: 'center' },
  heading: { ...Typography.h2, color: Colors.textPrimary },
  transcript: { ...Typography.body, color: Colors.textSecondary },
  error: { ...Typography.body, color: Colors.error },
});

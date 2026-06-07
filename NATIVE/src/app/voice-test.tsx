// TEMPORARY screen to verify the voice -> transcript -> API pipeline before
// Siri is wired up. Delete this whole file once Phase 2 works.
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { useVoiceCapture } from '@/features/voice/useVoiceCapture';

export default function VoiceTestScreen() {
  const { status, interim, final, error, start, stop } = useVoiceCapture();

  const listening = status === 'listening';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Voice capture test</Text>
        <Text style={styles.status}>status: {status}</Text>

        <View style={styles.block}>
          <Text style={styles.label}>interim</Text>
          <Text style={styles.transcript}>{interim || '—'}</Text>
        </View>

        <View style={styles.block}>
          <Text style={styles.label}>final</Text>
          <Text style={styles.transcript}>{final || '—'}</Text>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label={listening ? 'Stop' : 'Start listening'}
          variant={listening ? 'danger' : 'primary'}
          onPress={listening ? stop : start}
          fullWidth
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  content: { flex: 1, padding: Spacing.lg, gap: Spacing.lg, justifyContent: 'center' },
  title: { ...Typography.h2, color: Colors.textPrimary },
  status: { ...Typography.body, color: Colors.textSecondary },
  block: { gap: Spacing.xs },
  label: { ...Typography.label, color: Colors.textTertiary },
  transcript: { ...Typography.body, color: Colors.textPrimary },
  error: { ...Typography.body, color: Colors.error },
});

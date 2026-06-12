import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { UnlockFinanceAPI } from '@/api/finance';
import { ApiError, getFromSecureStore, saveToSecureStore } from '@/api/utils';
import { Button } from '@/components/ui/Button';
import { authenticateBiometric, getBiometricCapability } from '@/lib/biometrics';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

const PIN_LENGTH = 4;

export function FinanceLockGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [bioLabel, setBioLabel] = useState<string | null>(null);
  const biometricTried = useRef(false);

  const unlock = useMutation({
    mutationFn: (value: string) => UnlockFinanceAPI(value),
    onSuccess: (_data, value) => {
      // Remember the verified PIN so Face ID can replay it next time.
      void saveToSecureStore('financePin', value);
      setPin('');
      setError(null);
      onUnlocked();
    },
    onError: (err) => {
      const message = err instanceof ApiError ? err.message : 'Could not unlock finance.';
      setError(message);
      setPin('');
    },
  });

  async function runBiometric() {
    const ok = await authenticateBiometric('Unlock finance');
    if (!ok) return;
    const stored = await getFromSecureStore('financePin');
    if (stored) unlock.mutate(stored);
  }

  // On mount, if biometrics are enrolled and we have a stored PIN, offer Face ID
  // and auto-prompt once so opening the tab goes straight to the system sheet.
  useEffect(() => {
    let active = true;
    (async () => {
      const cap = await getBiometricCapability();
      const stored = await getFromSecureStore('financePin');
      if (!active || !cap.hasHardware || !cap.isEnrolled || !stored) return;
      setBioLabel(cap.label);
      if (!biometricTried.current) {
        biometricTried.current = true;
        void runBiometric();
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleChange(next: string) {
    const digits = next.replace(/[^0-9]/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
  }

  const canUnlock = pin.length === PIN_LENGTH && !unlock.isPending;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.iconCircle}>
        <Ionicons name="lock-closed" size={28} color={Colors.accent} />
      </View>

      <Text style={styles.title}>Finance is locked</Text>
      <Text style={styles.subtitle}>Enter your PIN to view your transactions and budgets.</Text>

      <TextInput
        style={[styles.input, error && styles.inputError]}
        value={pin}
        onChangeText={handleChange}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={PIN_LENGTH}
        placeholder="••••"
        placeholderTextColor={Colors.textTertiary}
        onSubmitEditing={() => canUnlock && unlock.mutate(pin)}
        returnKeyType="go"
      />

      {error ? <Text style={styles.error}>{error}</Text> : <View style={styles.errorSpacer} />}

      <Button
        label="Unlock"
        onPress={() => unlock.mutate(pin)}
        disabled={!canUnlock}
        loading={unlock.isPending}
        fullWidth
      />

      {bioLabel ? (
        <TouchableOpacity style={styles.bioButton} onPress={runBiometric} activeOpacity={0.7}>
          <Ionicons name="scan-outline" size={18} color={Colors.accent} />
          <Text style={styles.bioText}>Use {bioLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.section,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    backgroundColor: Colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  title: { ...Typography.h2, color: Colors.textPrimary, textAlign: 'center' },
  subtitle: {
    ...Typography.body,
    color: Colors.textTertiary,
    textAlign: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xxl,
  },
  input: {
    ...Typography.h3,
    width: '60%',
    textAlign: 'center',
    color: Colors.textPrimary,
    letterSpacing: 8,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputError: { borderColor: Colors.error },
  error: {
    ...Typography.bodySmall,
    color: Colors.error,
    textAlign: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  errorSpacer: { height: 18, marginTop: Spacing.md, marginBottom: Spacing.lg },
  bioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xl,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  bioText: { ...Typography.bodyMedium, color: Colors.accent },
});

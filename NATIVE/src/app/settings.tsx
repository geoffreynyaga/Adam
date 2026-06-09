import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import {
  authenticateBiometric,
  getBiometricCapability,
  isBiometricLockEnabled,
  setBiometricLockEnabled,
} from '@/lib/biometrics';

import { Ionicons } from '@expo/vector-icons';
import { LogoutAPI } from '@/api/accounts';
import { SafeAreaView } from 'react-native-safe-area-context';

const SETTINGS_ROWS = [
  { label: 'Profile', value: 'Display name and account basics' },
  { label: 'Haptics', value: 'Enabled for task completion only' },
  { label: 'Dump mode', value: 'Comic Neue toggle lands in Phase 5' },
  { label: 'Finance settings', value: 'Income, envelopes, commitments, contexts' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometrics');
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [capability, enabled] = await Promise.all([
        getBiometricCapability(),
        isBiometricLockEnabled(),
      ]);
      setBiometricAvailable(capability.hasHardware);
      setBiometricLabel(capability.label);
      setBiometricEnabled(enabled);
    })();
  }, []);

  async function enableBiometric() {
    const capability = await getBiometricCapability();
    if (!capability.hasHardware) {
      Alert.alert('Not supported', 'This device has no biometric hardware.');
      return;
    }
    if (!capability.isEnrolled) {
      Alert.alert(
        `Set up ${capability.label}`,
        `Add ${capability.label} in your device settings before enabling the lock.`,
      );
      return;
    }
    if (!(await authenticateBiometric(`Confirm ${capability.label}`))) return;
    await setBiometricLockEnabled(true);
    setBiometricEnabled(true);
  }

  async function disableBiometric() {
    if (!(await authenticateBiometric('Confirm to turn off the lock'))) return;
    await setBiometricLockEnabled(false);
    setBiometricEnabled(false);
  }

  async function handleBiometricToggle(next: boolean) {
    if (biometricBusy) return;
    setBiometricBusy(true);
    try {
      await (next ? enableBiometric() : disableBiometric());
    } finally {
      setBiometricBusy(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await LogoutAPI();
    } finally {
      setLoggingOut(false);
      router.replace('/(auth)/login');
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconButton} onPress={() => router.back()} activeOpacity={0.85}>
          <Ionicons name="arrow-back" color={Colors.textPrimary} size={20} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Home header entry point is now in place.</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.rowLabel}>{`Unlock with ${biometricLabel}`}</Text>
            <Text style={styles.rowValue}>
              {biometricAvailable
                ? 'Use it to sign in on the login screen'
                : 'No biometric hardware on this device'}
            </Text>
          </View>
          <Switch
            value={biometricEnabled}
            onValueChange={handleBiometricToggle}
            disabled={!biometricAvailable || biometricBusy}
            trackColor={{ false: Colors.border, true: Colors.accent }}
            thumbColor={Colors.white}
          />
        </View>

        {SETTINGS_ROWS.map((row) => (
          <View key={row.label} style={styles.row}>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <Text style={styles.rowValue}>{row.value}</Text>
          </View>
        ))}

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} disabled={loggingOut} activeOpacity={0.7}>
          {loggingOut
            ? <ActivityIndicator size="small" color={Colors.error} />
            : <Text style={styles.logoutText}>Log out</Text>
          }
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...Typography.h2,
    color: Colors.textPrimary,
  },
  subtitle: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  content: {
    paddingHorizontal: Spacing.screen,
    paddingBottom: Spacing.xxxl,
  },
  row: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.xl,
    marginTop: Spacing.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.xl,
    marginTop: Spacing.md,
  },
  switchText: {
    flex: 1,
  },
  rowLabel: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  rowValue: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  logoutBtn: {
    marginTop: Spacing.xxl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.error,
    paddingVertical: Spacing.lg,
    alignItems: 'center',
  },
  logoutText: {
    ...Typography.bodyMedium,
    color: Colors.error,
  },
});

import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LoginAPI, RegisterPushTokenAPI } from '@/api/accounts';
import React, { useEffect, useState } from 'react';
import { getFromSecureStore } from '@/api/utils';
import {
  authenticateBiometric,
  getBiometricCapability,
  isBiometricLockEnabled,
} from '@/lib/biometrics';
import { setLoggedIn } from '@/lib/authState';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;



export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [showBiometric, setShowBiometric] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometrics');
  const [biometricBusy, setBiometricBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [enabled, token] = await Promise.all([
        isBiometricLockEnabled(),
        getFromSecureStore('userToken'),
      ]);
      if (!enabled || !token) return;
      const capability = await getBiometricCapability();
      if (capability.hasHardware && capability.isEnrolled) {
        setBiometricLabel(capability.label);
        setShowBiometric(true);
      }
    })();
  }, []);

  async function handleBiometricLogin() {
    if (biometricBusy) return;
    setBiometricBusy(true);
    setError('');
    try {
      // The session token is kept in secure storage across a biometric logout,
      // so we only need to confirm it exists and verify the user is present.
      const token = await getFromSecureStore('userToken');
      if (!token) {
        setShowBiometric(false);
        return;
      }
      if (!(await authenticateBiometric(`Sign in with ${biometricLabel}`))) return;
      await setLoggedIn(true);
      router.replace('/(tabs)');
    } finally {
      setBiometricBusy(false);
    }
  }

  const emailError = emailTouched && email.length > 0 && !EMAIL_REGEX.test(email)
    ? 'Enter a valid email address.'
    : undefined;

  const canSubmit = EMAIL_REGEX.test(email) && password.length > 0 && !isSending;



  async function handleLogin() {
    if (!canSubmit) return;
    setIsSending(true);
    setError('');

    try {
      await LoginAPI({ email: email.trim().toLowerCase(), password });

      const pushToken = await getFromSecureStore('expoPushToken');
      if (pushToken) {
        try {
          await RegisterPushTokenAPI(pushToken);
        } catch {
          // non-fatal
        }
      }

      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err?.message ?? 'Login failed. Check your credentials.');
    } finally {
      setIsSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Wordmark - anchored to top */}
          <View style={styles.header}>
            <Text style={styles.wordmark}>ADAM</Text>
            <Text style={styles.tagline}>Outthink the overwhelm.</Text>
          </View>

          {/* Form - anchored to bottom half */}
          <View style={styles.formContainer}>
            <View style={styles.form}>
              <Input
                label="Email"
                placeholder="your@email.com"
                value={email}
                onChangeText={setEmail}
                onBlur={() => setEmailTouched(true)}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                error={emailError}
              />

              <View style={styles.passwordWrap}>
                <Input
                  label="Password"
                  placeholder="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!passwordVisible}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                  containerStyle={styles.passwordInput}
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setPasswordVisible((v) => !v)}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Ionicons
                    name={passwordVisible ? 'eye-outline' : 'eye-off-outline'}
                    size={20}
                    color={Colors.textTertiary}
                  />
                </TouchableOpacity>
              </View>

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Button
                label={isSending ? 'Signing in...' : 'Sign in'}
                onPress={handleLogin}
                loading={isSending}
                disabled={!canSubmit}
                fullWidth
                size="lg"
                style={styles.cta}
              />

              {showBiometric && (
                <TouchableOpacity
                  style={styles.biometricBtn}
                  onPress={handleBiometricLogin}
                  disabled={biometricBusy}
                  activeOpacity={0.8}
                >
                  <Ionicons name="finger-print" size={20} color={Colors.accent} />
                  <Text style={styles.biometricText}>
                    {biometricBusy ? 'Verifying…' : `Sign in with ${biometricLabel}`}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Sign up link */}
            <View style={styles.signUpRow}>
              <Text style={styles.signUpPrompt}>No account yet?</Text>
              <TouchableOpacity
                onPress={() => router.push('/(auth)/register')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.signUpLink}>Request access</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.section * 1.5,
    paddingBottom: Spacing.section,
  },
  header: {
    // Sits near the top with generous space below before the form
    marginBottom: Spacing.section * 2,
  },
  wordmark: {
    ...Typography.display1,
    color: Colors.accent,
    letterSpacing: 6,
  },
  tagline: {
    ...Typography.bodyLarge,
    color: Colors.textTertiary,
    marginTop: Spacing.sm,
  },
  formContainer: {
    gap: Spacing.xxl,
  },
  form: {
    gap: Spacing.lg,
  },
  passwordWrap: {
    position: 'relative',
  },
  passwordInput: {
    flex: 1,
  },
  eyeBtn: {
    position: 'absolute',
    right: Spacing.lg,
    bottom: 16,
  },
  errorText: {
    ...Typography.bodySmall,
    color: Colors.error,
  },
  cta: {
    marginTop: Spacing.sm,
  },
  biometricBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  biometricText: {
    ...Typography.bodyMedium,
    color: Colors.accent,
  },
  signUpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
  },
  signUpPrompt: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  signUpLink: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
    textDecorationLine: 'underline',
    textDecorationColor: Colors.accent,
  },
});

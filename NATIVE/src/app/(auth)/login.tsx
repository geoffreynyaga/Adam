import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import { LoginAPI, RegisterPushTokenAPI } from '@/api/accounts';
import { getFromSecureStore, saveToSecureStore } from '@/api/utils';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Ionicons } from '@expo/vector-icons';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) return null;
  if (Platform.OS === 'ios') return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return null;

  try {
    const token = (await Notifications.getExpoPushTokenAsync()).data;
    return token;
  } catch {
    return null;
  }
}

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');

  const emailError = emailTouched && email.length > 0 && !EMAIL_REGEX.test(email)
    ? 'Enter a valid email address.'
    : undefined;

  const canSubmit = EMAIL_REGEX.test(email) && password.length > 0 && !isSending;

  useEffect(() => {
    registerForPushNotifications().then(async (token) => {
      if (token) await saveToSecureStore('expoPushToken', token);
    });
  }, []);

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

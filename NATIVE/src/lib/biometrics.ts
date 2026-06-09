/**
 * Biometric unlock helpers (Face ID on iOS, fingerprint/face on Android).
 *
 * Wraps expo-local-authentication and stores the user's opt-in flag in secure
 * storage. The flag is intentionally NOT cleared on logout, since the lock is a
 * device-level preference rather than session state.
 *
 * The native module is loaded with a guarded require so a dev client that was
 * built before the module was installed degrades gracefully (lock reads as
 * unavailable) instead of crashing at import time.
 */

import { getFromSecureStore, saveToSecureStore } from '@/api/utils';

let LocalAuthentication: typeof import('expo-local-authentication') | null = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch {
  LocalAuthentication = null;
}

// AuthenticationType enum values from expo-local-authentication. Hardcoded so
// the labels resolve even when the native module failed to load.
const TYPE_FINGERPRINT = 1;
const TYPE_FACIAL_RECOGNITION = 2;
const TYPE_IRIS = 3;

export interface BiometricCapability {
  /** Device has biometric hardware. */
  hasHardware: boolean;
  /** User has enrolled at least one biometric. */
  isEnrolled: boolean;
  /** Human label for the available biometric, e.g. "Face ID". */
  label: string;
}

/** Resolve a friendly label for the strongest available biometric type. */
function labelForTypes(types: number[]): string {
  if (types.includes(TYPE_FACIAL_RECOGNITION)) return 'Face ID';
  if (types.includes(TYPE_FINGERPRINT)) return 'Fingerprint';
  if (types.includes(TYPE_IRIS)) return 'Iris';
  return 'Biometrics';
}

export async function getBiometricCapability(): Promise<BiometricCapability> {
  if (!LocalAuthentication) {
    return { hasHardware: false, isEnrolled: false, label: 'Biometrics' };
  }
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    return { hasHardware, isEnrolled, label: labelForTypes(types) };
  } catch {
    return { hasHardware: false, isEnrolled: false, label: 'Biometrics' };
  }
}

/** Prompt the system biometric sheet. Returns true only on a verified match. */
export async function authenticateBiometric(promptMessage: string): Promise<boolean> {
  if (!LocalAuthentication) return false;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
      // Android: require Class 3 biometrics (fingerprint / 3D face). iOS ignores.
      biometricsSecurityLevel: 'strong',
    });
    return result.success;
  } catch {
    return false;
  }
}

export async function isBiometricLockEnabled(): Promise<boolean> {
  return (await getFromSecureStore('biometricLockEnabled')) === '1';
}

export async function setBiometricLockEnabled(enabled: boolean): Promise<void> {
  await saveToSecureStore('biometricLockEnabled', enabled ? '1' : '0');
}

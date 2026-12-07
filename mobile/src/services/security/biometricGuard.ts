import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

export interface BiometricResult {
  authenticated: boolean;
  reason?: string;
}

export async function requireBiometricConfirmation(reason: string): Promise<BiometricResult> {
  if (Platform.OS === 'web') {
    const confirmed =
      typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`${reason}\n\nConfirm high-privilege Admin action?`)
        : true;
    return confirmed
      ? { authenticated: true }
      : { authenticated: false, reason: 'Confirmation cancelled.' };
  }

  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();

    if (!hasHardware || !isEnrolled) {
      return {
        authenticated: false,
        reason: 'Biometric or device passcode authentication is not configured on this device.',
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      fallbackLabel: 'Use Device Passcode',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    if (result.success) {
      return { authenticated: true };
    }

    return {
      authenticated: false,
      reason: result.error === 'user_cancel' ? 'Authentication cancelled.' : 'Authentication failed.',
    };
  } catch (error) {
    return {
      authenticated: false,
      reason: error instanceof Error ? error.message : 'Biometric authentication error.',
    };
  }
}

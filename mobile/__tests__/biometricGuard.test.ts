import * as LocalAuthentication from 'expo-local-authentication';
import { requireBiometricConfirmation } from '@/services/security/biometricGuard';

describe('biometricGuard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns authenticated=true when hardware is enrolled and prompt succeeds', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValueOnce(true);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValueOnce(true);
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({ success: true });

    const res = await requireBiometricConfirmation('Confirm refund');
    expect(res.authenticated).toBe(true);
  });

  it('returns authenticated=false when user cancels', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValueOnce(true);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValueOnce(true);
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: 'user_cancel',
    });

    const res = await requireBiometricConfirmation('Confirm role change');
    expect(res.authenticated).toBe(false);
    expect(res.reason).toBe('Authentication cancelled.');
  });

  it('returns authenticated=false when biometric hardware is unavailable', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValueOnce(false);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValueOnce(false);

    const res = await requireBiometricConfirmation('Confirm admin action');
    expect(res.authenticated).toBe(false);
    expect(res.reason).toContain('not configured');
  });
});

import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'DevMeet Egypt',
  slug: 'devmeet-egypt',
  version: '1.0.0',
  icon: './assets/icon.png',
  orientation: 'portrait',
  scheme: 'devmeet',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0A0E1A',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'eg.devmeet.app',
    infoPlist: {
      NSCameraUsageDescription: 'Scan attendee QR tickets at event check-in or take event cover photos.',
      NSPhotoLibraryUsageDescription: 'Upload event cover photos and profile avatars.',
      NSLocationWhenInUseUsageDescription: 'Discover nearby developer meetups across Egypt.',
      NSCalendarsUsageDescription: 'Add DevMeet Egypt meetups to your calendar.',
      NSFaceIDUsageDescription: 'Confirm sensitive organizer and admin actions securely.',
    },
  },
  android: {
    package: 'eg.devmeet.app',
    adaptiveIcon: {
      foregroundImage: './assets/icon.png',
      backgroundColor: '#0A0E1A',
    },
    permissions: [
      'CAMERA',
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'READ_CALENDAR',
      'WRITE_CALENDAR',
      'USE_BIOMETRIC',
      'USE_FINGERPRINT',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0A0E1A',
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: 'Allow DevMeet Egypt to scan attendee QR tickets at event doors.',
      },
    ],
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Allow DevMeet Egypt to verify your identity for admin actions.',
      },
    ],
    'expo-notifications',
    [
      '@stripe/stripe-react-native',
      {
        merchantIdentifier: 'merchant.eg.devmeet.app',
        enableGooglePay: true,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  web: {
    bundler: 'metro',
    output: 'single',
    backgroundColor: '#0A0E1A',
  },
});

import '../global.css';
import React, { useEffect } from 'react';
import { Platform, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { StripeProviderBridge } from '@/components/payments/StripeProviderBridge';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ColdStartBanner } from '@/components/common/ColdStartBanner';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { OfflineBanner } from '@/components/common/OfflineBanner';
import { ClerkAuthBridge } from '@/services/auth/ClerkAuthBridge';
import { useAppSelector } from '@/store/hooks';
import { persistor, store } from '@/store/store';
import { colors } from '@/theme/tokens';

const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
const stripePublishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

function OnboardingGate({ children }: { children: React.ReactNode }) {
  const hasCompletedOnboarding = useAppSelector((s) => s.preferences.hasCompletedOnboarding);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const onOnboarding = segments[0] === 'onboarding';
    const onAuth = segments[0] === '(auth)';
    if (!hasCompletedOnboarding && !onOnboarding && !onAuth) {
      router.replace('/onboarding');
    }
  }, [hasCompletedOnboarding, segments, router]);

  return <>{children}</>;
}

function AppShell() {
  return (
    <SafeAreaProvider>
      <BottomSheetModalProvider>
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar style="light" />
          <OfflineBanner />
          <ColdStartBanner />
          <OnboardingGate>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen name="onboarding" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="activities/[id]" />
              <Stack.Screen name="organizer/create" />
              <Stack.Screen name="organizer/edit/[id]" />
              <Stack.Screen name="organizer/scanner" />
              <Stack.Screen name="admin/index" />
            </Stack>
          </OnboardingGate>
        </SafeAreaView>
      </BottomSheetModalProvider>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ErrorBoundary>
        <Provider store={store}>
          <PersistGate loading={null} persistor={persistor}>
            <StripeProviderBridge publishableKey={stripePublishableKey || 'pk_test_sandbox_placeholder'}>
              {clerkPublishableKey ? (
                <ClerkProvider
                  publishableKey={clerkPublishableKey}
                  tokenCache={tokenCache}
                >
                  <ClerkAuthBridge />
                  <AppShell />
                </ClerkProvider>
              ) : (
                <View className="flex-1 bg-bg">
                  <View className="mx-4 mt-12 rounded-xl border border-warning/40 bg-surface px-4 py-2.5">
                    <Text className="text-xs font-semibold text-warning">
                      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY not set — running in guest preview mode
                    </Text>
                  </View>
                  <AppShell />
                </View>
              )}
            </StripeProviderBridge>
          </PersistGate>
        </Provider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSignIn } from '@clerk/expo';
import { NeonButton } from '@/components/common/NeonButton';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { completeOnboarding } from '@/store/slices/preferencesSlice';
import { colors } from '@/theme/tokens';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin.demo@devmeet-egypt.com' },
  { label: 'Organizer', email: 'organizer.demo@devmeet-egypt.com' },
  { label: 'Moderator', email: 'moderator.demo@devmeet-egypt.com' },
  { label: 'Attendee', email: 'user.demo@devmeet-egypt.com' },
] as const;

const DEMO_PASSWORD = 'DevMeetEgypt@2026!';

function extractClerkError(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const e = err as {
    longMessage?: string;
    message?: string;
    errors?: { longMessage?: string; message?: string }[];
  };
  return e.errors?.[0]?.longMessage ?? e.errors?.[0]?.message ?? e.longMessage ?? e.message ?? fallback;
}

export default function SignInScreen() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { hasCompletedOnboarding, favoriteTracks, preferredCity } = useAppSelector(
    (s) => s.preferences
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSignIn = async () => {
    if (!signIn) return;
    setError(null);
    setLoading(true);
    try {
      const { error: pwError } = await signIn.password({
        emailAddress: email.trim(),
        password,
      });

      if (pwError) {
        setError(extractClerkError(pwError, 'Invalid email or password.'));
        return;
      }

      if (signIn.status === 'complete') {
        if (!hasCompletedOnboarding) {
          dispatch(completeOnboarding({ favoriteTracks, preferredCity }));
        }
        const { error: finError } = await signIn.finalize({
          navigate: () => {
            router.replace('/(tabs)');
          },
        });
        if (finError) {
          setError(extractClerkError(finError, 'Could not activate session.'));
        }
      } else {
        setError(`Additional verification required (${signIn.status ?? 'unknown'}).`);
      }
    } catch (err: unknown) {
      setError(extractClerkError(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  };

  const displayedError =
    error ??
    errors?.fields?.identifier?.message ??
    errors?.fields?.password?.message ??
    errors?.global?.[0]?.message ??
    null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-bg"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text className="mb-1 text-2xl font-bold text-white">Welcome back</Text>
        <Text className="mb-6 text-sm text-muted">
          Sign in to manage tickets, RSVP, and join event chat.
        </Text>

        {displayedError ? (
          <View className="mb-4 rounded-xl border border-danger/40 bg-danger/10 p-3">
            <Text className="text-xs text-danger">{displayedError}</Text>
          </View>
        ) : null}

        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email address"
          placeholderTextColor={colors.textDim}
          className="mb-3 rounded-xl border border-white/10 bg-surface px-4 py-3.5 text-white"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Password"
          placeholderTextColor={colors.textDim}
          className="mb-6 rounded-xl border border-white/10 bg-surface px-4 py-3.5 text-white"
        />

        <NeonButton
          title="Sign In"
          onPress={onSignIn}
          loading={loading || fetchStatus === 'fetching'}
        />

        {/* Quick-fill demo roles for recruiters & QA */}
        <View className="mt-6 rounded-2xl border border-white/10 bg-surface p-3.5">
          <Text className="mb-2 text-[11px] font-bold uppercase text-accent">
            1-Tap Demo Role Fill (Portfolio Preview)
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((demo) => (
              <Pressable
                key={demo.label}
                onPress={() => {
                  setEmail(demo.email);
                  setPassword(DEMO_PASSWORD);
                  setError(null);
                }}
                className="rounded-lg border border-primary/30 bg-elevated px-3 py-1.5"
              >
                <Text className="text-xs font-semibold text-white">{demo.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View className="mt-6 flex-row items-center justify-center gap-1.5">
          <Text className="text-xs text-muted">New to DevMeet Egypt?</Text>
          <Link href="/(auth)/sign-up" asChild>
            <Pressable>
              <Text className="text-xs font-semibold text-primary">Create account</Text>
            </Pressable>
          </Link>
        </View>

        <Pressable onPress={() => router.replace('/(tabs)')} className="mt-4 items-center py-2">
          <Text className="text-xs text-dim">Continue as guest</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

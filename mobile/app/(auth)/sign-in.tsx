import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSignIn } from '@clerk/clerk-expo';
import { NeonButton } from '@/components/common/NeonButton';
import { colors } from '@/theme/tokens';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin.demo@devmeet-egypt.com' },
  { label: 'Organizer', email: 'organizer.demo@devmeet-egypt.com' },
  { label: 'Moderator', email: 'moderator.demo@devmeet-egypt.com' },
  { label: 'Attendee', email: 'user.demo@devmeet-egypt.com' },
] as const;

const DEMO_PASSWORD = 'DevMeetEgypt@2026!';

export default function SignInScreen() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSignIn = async () => {
    if (!isLoaded) return;
    setError(null);
    setLoading(true);
    try {
      const attempt = await signIn.create({ identifier: email.trim(), password });
      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
        router.replace('/(tabs)');
      } else {
        setError('Additional verification required.');
      }
    } catch (err: unknown) {
      const msg =
        (err as { errors?: { message?: string }[] })?.errors?.[0]?.message ??
        'Invalid email or password.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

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

        {error ? (
          <View className="mb-4 rounded-xl border border-danger/40 bg-danger/10 p-3">
            <Text className="text-xs text-danger">{error}</Text>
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

        <NeonButton title="Sign In" onPress={onSignIn} loading={loading} />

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

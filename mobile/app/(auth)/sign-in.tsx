import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSignIn } from '@clerk/clerk-expo';
import { NeonButton } from '@/components/common/NeonButton';
import { colors } from '@/theme/tokens';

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
      className="flex-1 justify-center bg-bg px-6"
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
    </KeyboardAvoidingView>
  );
}

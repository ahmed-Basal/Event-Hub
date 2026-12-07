import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSignUp } from '@clerk/clerk-expo';
import { NeonButton } from '@/components/common/NeonButton';
import { colors } from '@/theme/tokens';

export default function SignUpScreen() {
  const { isLoaded, signUp, setActive } = useSignUp();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [pendingVerification, setPendingVerification] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSignUp = async () => {
    if (!isLoaded) return;
    setError(null);
    setLoading(true);
    try {
      await signUp.create({ emailAddress: email.trim(), password });
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setPendingVerification(true);
    } catch (err: unknown) {
      const msg =
        (err as { errors?: { message?: string }[] })?.errors?.[0]?.message ??
        'Could not create account.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const onVerify = async () => {
    if (!isLoaded) return;
    setError(null);
    setLoading(true);
    try {
      const attempt = await signUp.attemptEmailAddressVerification({ code: code.trim() });
      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
        router.replace('/(tabs)');
      } else {
        setError('Verification incomplete.');
      }
    } catch (err: unknown) {
      const msg =
        (err as { errors?: { message?: string }[] })?.errors?.[0]?.message ??
        'Invalid verification code.';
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
      <Text className="mb-1 text-2xl font-bold text-white">
        {pendingVerification ? 'Verify your email' : 'Join DevMeet Egypt'}
      </Text>
      <Text className="mb-6 text-sm text-muted">
        {pendingVerification
          ? 'Enter the 6-digit code sent to your email.'
          : 'Create your developer account in seconds.'}
      </Text>

      {error ? (
        <View className="mb-4 rounded-xl border border-danger/40 bg-danger/10 p-3">
          <Text className="text-xs text-danger">{error}</Text>
        </View>
      ) : null}

      {!pendingVerification ? (
        <>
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
            placeholder="Password (8+ chars)"
            placeholderTextColor={colors.textDim}
            className="mb-6 rounded-xl border border-white/10 bg-surface px-4 py-3.5 text-white"
          />
          <NeonButton title="Create Account" onPress={onSignUp} loading={loading} />
        </>
      ) : (
        <>
          <TextInput
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            placeholder="Verification code"
            placeholderTextColor={colors.textDim}
            className="mb-6 rounded-xl border border-white/10 bg-surface px-4 py-3.5 text-white"
          />
          <NeonButton title="Verify & Continue" onPress={onVerify} loading={loading} />
        </>
      )}

      <View className="mt-6 flex-row items-center justify-center gap-1.5">
        <Text className="text-xs text-muted">Already have an account?</Text>
        <Link href="/(auth)/sign-in" asChild>
          <Pressable>
            <Text className="text-xs font-semibold text-primary">Sign in</Text>
          </Pressable>
        </Link>
      </View>
    </KeyboardAvoidingView>
  );
}

import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSignUp } from '@clerk/expo';
import { NeonButton } from '@/components/common/NeonButton';
import { colors } from '@/theme/tokens';

function extractClerkError(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const e = err as {
    longMessage?: string;
    message?: string;
    errors?: { longMessage?: string; message?: string }[];
  };
  return e.errors?.[0]?.longMessage ?? e.errors?.[0]?.message ?? e.longMessage ?? e.message ?? fallback;
}

export default function SignUpScreen() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [pendingVerification, setPendingVerification] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSignUp = async () => {
    if (!signUp) return;
    setError(null);
    setLoading(true);
    try {
      const { error: createErr } = await signUp.password({
        emailAddress: email.trim(),
        password,
      });
      if (createErr) {
        setError(extractClerkError(createErr, 'Could not create account.'));
        return;
      }

      const { error: sendErr } = await signUp.verifications.sendEmailCode();
      if (sendErr) {
        setError(extractClerkError(sendErr, 'Could not send verification email.'));
        return;
      }

      setPendingVerification(true);
    } catch (err: unknown) {
      setError(extractClerkError(err, 'Could not create account.'));
    } finally {
      setLoading(false);
    }
  };

  const onVerify = async () => {
    if (!signUp) return;
    setError(null);
    setLoading(true);
    try {
      const { error: verifyErr } = await signUp.verifications.verifyEmailCode({
        code: code.trim(),
      });
      if (verifyErr) {
        setError(extractClerkError(verifyErr, 'Invalid verification code.'));
        return;
      }

      if (signUp.status === 'complete') {
        const { error: finErr } = await signUp.finalize({
          navigate: () => {
            router.replace('/(tabs)');
          },
        });
        if (finErr) {
          setError(extractClerkError(finErr, 'Could not activate session.'));
        }
      } else {
        setError('Verification incomplete.');
      }
    } catch (err: unknown) {
      setError(extractClerkError(err, 'Invalid verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const displayedError =
    error ??
    errors?.fields?.emailAddress?.message ??
    errors?.fields?.password?.message ??
    errors?.fields?.code?.message ??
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
        <Text className="mb-1 text-2xl font-bold text-white">
          {pendingVerification ? 'Verify your email' : 'Join DevMeet Egypt'}
        </Text>
        <Text className="mb-6 text-sm text-muted">
          {pendingVerification
            ? 'Enter the 6-digit code sent to your email.'
            : 'Create your developer account in seconds.'}
        </Text>

        {displayedError ? (
          <View className="mb-4 rounded-xl border border-danger/40 bg-danger/10 p-3">
            <Text className="text-xs text-danger">{displayedError}</Text>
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
              placeholder="Password (15+ chars)"
              placeholderTextColor={colors.textDim}
              className="mb-6 rounded-xl border border-white/10 bg-surface px-4 py-3.5 text-white"
            />
            <View nativeID="clerk-captcha" />
            <NeonButton
              title="Create Account"
              onPress={onSignUp}
              loading={loading || fetchStatus === 'fetching'}
            />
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
            <NeonButton
              title="Verify & Continue"
              onPress={onVerify}
              loading={loading || fetchStatus === 'fetching'}
            />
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

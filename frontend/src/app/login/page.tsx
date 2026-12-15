import { Suspense } from 'react';
import type { Metadata } from 'next';
import ClerkLoginWithQuickRoles from '@modules/identity/components/ClerkLoginWithQuickRoles';
import LoginForm from '@modules/identity/components/LoginForm';
import { tokens } from '@/theme/tokens';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your DevMeet account.',
};

const loginFallback = (
  <div
    style={{
      maxWidth: 460,
      height: 440,
      margin: '40px auto',
      borderRadius: 20,
      backgroundColor: tokens.surface,
      border: `1px solid ${tokens.border}`,
    }}
  />
);

export default function LoginPage() {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <Suspense fallback={loginFallback}>
        <ClerkLoginWithQuickRoles />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={loginFallback}>
      <LoginForm />
    </Suspense>
  );
}

import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SignIn } from '@clerk/nextjs';
import LoginForm from '@modules/identity/components/LoginForm';
import { tokens } from '@/theme/tokens';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your DevMeet account.',
};

export default function LoginPage() {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 16px' }}>
        <SignIn routing="hash" signUpUrl="/register" forceRedirectUrl="/activities" />
      </div>
    );
  }

  return (
    <Suspense
      fallback={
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
      }
    >
      <LoginForm />
    </Suspense>
  );
}

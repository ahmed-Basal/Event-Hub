import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SignIn } from '@clerk/nextjs';
import LoginForm from '@modules/identity/components/LoginForm';
import { devMeetClerkAppearance } from '@/theme/clerkAppearance';
import { tokens } from '@/theme/tokens';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your DevMeet account.',
};

export default function LoginPage() {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <div
        style={{
          minHeight: 'calc(100vh - 140px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '40px 16px',
          background:
            'radial-gradient(circle at 50% 18%, rgba(14, 165, 233, 0.14) 0%, rgba(10, 14, 26, 0) 60%)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              display: 'inline-block',
              padding: '6px 14px',
              borderRadius: 999,
              backgroundColor: 'rgba(14, 165, 233, 0.12)',
              border: '1px solid rgba(14, 165, 233, 0.35)',
              color: '#38BDF8',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              marginBottom: 12,
            }}
          >
            DEVMEET EGYPT • لمة مبرمجين
          </div>
          <h1
            style={{
              margin: 0,
              color: tokens.textPrimary,
              fontSize: '1.75rem',
              fontWeight: 800,
              letterSpacing: '-0.02em',
            }}
          >
            Welcome back, Engineer
          </h1>
          <p style={{ margin: '6px 0 0', color: tokens.textSecondary, fontSize: 14 }}>
            Sign in to reserve seats, join discussions, and manage your tickets.
          </p>
        </div>
        <SignIn
          appearance={devMeetClerkAppearance}
          routing="hash"
          signUpUrl="/register"
          forceRedirectUrl="/activities"
        />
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

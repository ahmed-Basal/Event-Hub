import type { Metadata } from 'next';
import { SignUp } from '@clerk/nextjs';
import RegisterForm from '@modules/identity/components/RegisterForm';

export const metadata: Metadata = {
  title: 'Create Account',
  description: 'Register a new DevMeet account.',
};

export default function RegisterPage() {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 16px' }}>
        <SignUp routing="hash" signInUrl="/login" forceRedirectUrl="/activities" />
      </div>
    );
  }

  return <RegisterForm />;
}

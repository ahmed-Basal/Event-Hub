import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { AdminDashboardClient } from '@modules/admin';
import {
  type BffSessionData,
  decryptPayload,
  SESSION_COOKIE_NAME,
} from '@/core/auth/bffSession';

export default async function AdminPage() {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY) {
    const { userId } = await auth();
    if (!userId) {
      redirect('/login?returnTo=/admin');
    }
    return <AdminDashboardClient />;
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? decryptPayload<BffSessionData>(sessionCookie) : null;

  if (!session) {
    redirect('/login?returnTo=/admin');
  }

  if (!session.user.roles?.includes('Admin')) {
    redirect('/activities');
  }

  return <AdminDashboardClient />;
}

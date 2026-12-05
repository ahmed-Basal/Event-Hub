import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@modules/admin';
import {
  type BffSessionData,
  decryptPayload,
  SESSION_COOKIE_NAME,
} from '@/core/auth/bffSession';

export default async function AdminPage() {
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

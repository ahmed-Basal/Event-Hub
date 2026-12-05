import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import ActivityFormClient from '@modules/activities/components/ActivityFormClient';
import {
  type BffSessionData,
  decryptPayload,
  SESSION_COOKIE_NAME,
} from '@/core/auth/bffSession';

export const metadata: Metadata = {
  title: 'Create Activity',
};

export default async function CreateActivityPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? decryptPayload<BffSessionData>(sessionCookie) : null;

  if (!session) {
    redirect('/login?returnTo=/createActivity');
  }

  const roles = session.user.roles ?? [];
  if (!roles.includes('Admin') && !roles.includes('Organizer')) {
    redirect('/activities');
  }

  return <ActivityFormClient />;
}

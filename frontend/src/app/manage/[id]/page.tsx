import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import ActivityFormClient from '@modules/activities/components/ActivityFormClient';
import {
  type BffSessionData,
  decryptPayload,
  SESSION_COOKIE_NAME,
} from '@/core/auth/bffSession';

export const metadata: Metadata = {
  title: 'Manage Activity',
};

export default async function ManageActivityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY) {
    const { userId } = await auth();
    if (!userId) {
      redirect(`/login?returnTo=${encodeURIComponent(`/manage/${id}`)}`);
    }
    return <ActivityFormClient activityId={id} />;
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? decryptPayload<BffSessionData>(sessionCookie) : null;

  if (!session) {
    redirect(`/login?returnTo=${encodeURIComponent(`/manage/${id}`)}`);
  }

  const roles = session.user.roles ?? [];
  if (!roles.includes('Admin') && !roles.includes('Organizer')) {
    redirect('/activities');
  }

  return <ActivityFormClient activityId={id} />;
}

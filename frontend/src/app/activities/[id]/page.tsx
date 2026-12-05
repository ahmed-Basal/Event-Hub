import type { Metadata } from 'next';
import { serverFetch } from '@/core/api/serverFetch';
import type { Activity } from '@modules/activities';
import ActivityDetailsClient from '@modules/activities/components/ActivityDetailsClient';

interface PageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: 'Activity Details',
  description: 'View meetup details, attendees, location map, and live SignalR chat on DevMeet.',
};

export default async function ActivityDetailsPage({ params }: PageProps) {
  const { id } = await params;
  const res = await serverFetch<Activity>(`/activities/${encodeURIComponent(id)}`);
  return <ActivityDetailsClient activityId={id} initialActivity={res?.data ?? null} />;
}

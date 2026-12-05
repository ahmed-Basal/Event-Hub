import type { Metadata } from 'next';
import { serverFetch } from '@/core/api/serverFetch';
import type { UserProfile } from '@modules/profiles';
import ProfilePageClient from '@modules/profiles/components/ProfilePageClient';

interface PageProps {
  params: Promise<{ username: string }>;
}

export const metadata: Metadata = {
  title: 'Developer Profile',
  description: 'View developer profile, bio, photos, meetups, and network on DevMeet.',
};

export default async function ProfilePage({ params }: PageProps) {
  const { username } = await params;
  const res = await serverFetch<UserProfile>(`/profiles/${encodeURIComponent(username)}`);
  return <ProfilePageClient username={username} initialProfile={res?.data ?? null} />;
}

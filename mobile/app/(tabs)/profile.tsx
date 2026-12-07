import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Shield, ShieldCheck } from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { baseApi } from '@/store/api/baseApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { resetOnboarding } from '@/store/slices/preferencesSlice';
import { clearCachedOrders } from '@/store/slices/ticketsCacheSlice';
import { colors } from '@/theme/tokens';

export default function ProfileScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isSignedIn, signOut } = useAuth();
  const { data: userResp } = useGetCurrentUserQuery(undefined, { skip: !isSignedIn });
  const { favoriteTracks, preferredCity } = useAppSelector((s) => s.preferences);

  const user = isSignedIn ? userResp?.data : undefined;
  const roles = user?.roles ?? [];
  const isOrganizerOrAdmin = roles.includes('Organizer') || roles.includes('Admin');
  const isModerator = roles.includes('Moderator');
  const isAdmin = roles.includes('Admin');

  const handleSignOut = async () => {
    await signOut();
    dispatch(clearCachedOrders());
    dispatch(baseApi.util.resetApiState());
  };

  return (
    <ScrollView className="flex-1 bg-bg" contentContainerStyle={{ padding: 20 }}>
      <Text className="mb-4 text-xl font-bold text-white">Profile &amp; Workspace</Text>

      <View className="mb-5 rounded-2xl border border-white/10 bg-surface p-4">
        <Text className="text-lg font-bold text-white">
          {user?.displayName ?? (isSignedIn ? 'DevMeet Member' : 'Guest Explorer')}
        </Text>
        <Text className="mb-3 text-xs text-muted">
          {user?.username ? `@${user.username}` : 'Sign in to sync tickets, RSVP, and roles'}
        </Text>
        {roles.length > 0 ? (
          <View className="flex-row flex-wrap gap-2">
            {roles.map((role) => (
              <View key={role} className="rounded-full bg-primary/15 px-3 py-1">
                <Text className="text-xs font-semibold text-primary">{role}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View className="mb-5 rounded-2xl border border-white/10 bg-surface p-4">
        <Text className="mb-1 text-sm font-semibold text-white">Feed Preferences</Text>
        <Text className="mb-3 text-xs text-muted">
          City: {preferredCity ?? 'All Egypt'} · Tracks:{' '}
          {favoriteTracks.length > 0 ? favoriteTracks.join(', ') : 'All'}
        </Text>
        <NeonButton
          title="Edit Onboarding Preferences"
          variant="secondary"
          onPress={() => {
            dispatch(resetOnboarding());
            router.replace('/onboarding');
          }}
        />
      </View>

      {isModerator ? (
        <View className="mb-5 rounded-2xl border border-warning/30 bg-surface p-4">
          <View className="mb-2 flex-row items-center gap-2">
            <Shield size={18} color={colors.warning} />
            <Text className="text-sm font-bold text-white">Community Moderator</Text>
          </View>
          <Text className="mb-3 text-xs text-muted">
            Verified community steward badge active. Monitor Live Q&amp;A threads across Cairo &amp; Alexandria meetups.
          </Text>
          <NeonButton
            title="Browse Live Q&A Meetups"
            variant="secondary"
            onPress={() => router.push('/(tabs)')}
          />
        </View>
      ) : null}

      {isOrganizerOrAdmin ? (
        <View className="mb-5 rounded-2xl border border-accent/30 bg-surface p-4">
          <View className="mb-2 flex-row items-center gap-2">
            <ShieldCheck size={18} color={colors.accent} />
            <Text className="text-sm font-bold text-white">
              {isAdmin ? 'Organizer & Admin Tools' : 'Organizer Studio'}
            </Text>
          </View>
          <Text className="mb-3 text-xs text-muted">
            Publish meetups, scan QR passes offline-first, and manage community operations.
          </Text>
          <View className="gap-2.5">
            <NeonButton
              title="Create New Meetup"
              onPress={() => router.push('/organizer/create' as never)}
            />
            <NeonButton
              title="Open Pro QR Door Scanner"
              variant="secondary"
              onPress={() => router.push('/organizer/scanner' as never)}
            />
            {isAdmin ? (
              <NeonButton
                title="Open Admin Command Center"
                variant="primary"
                onPress={() => router.push('/admin' as never)}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {isSignedIn ? (
        <NeonButton title="Sign Out" variant="danger" onPress={() => void handleSignOut()} />
      ) : (
        <NeonButton title="Sign In with Clerk" onPress={() => router.push('/(auth)/sign-in')} />
      )}
    </ScrollView>
  );
}

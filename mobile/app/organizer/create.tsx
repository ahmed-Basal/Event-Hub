import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, ShieldAlert } from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { NeonSkeleton } from '@/components/common/NeonSkeleton';
import { EventForm } from '@/components/organizer/EventForm';
import {
  useCreateActivityMutation,
  type CreateActivityBody,
} from '@/store/api/endpoints/activitiesApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { colors } from '@/theme/tokens';

export default function CreateEventScreen() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { data: meResp, isLoading: isMeLoading } = useGetCurrentUserQuery(undefined, {
    skip: !isSignedIn,
  });
  const [createActivity, { isLoading }] = useCreateActivityMutation();

  const roles = meResp?.data?.roles ?? [];
  const canOrganize = Boolean(isSignedIn && (roles.includes('Organizer') || roles.includes('Admin')));

  if (isSignedIn && isMeLoading) {
    return (
      <View className="flex-1 bg-bg px-4 pt-6">
        <NeonSkeleton className="mb-4 h-12 w-2/3 rounded-xl" />
        <NeonSkeleton className="h-44 w-full rounded-2xl" />
      </View>
    );
  }

  if (!canOrganize) {
    return (
      <View className="flex-1 items-center justify-center bg-bg px-6">
        <ShieldAlert size={40} color={colors.danger} />
        <Text className="mt-3 text-xl font-bold text-white">Organizer Access Required</Text>
        <Text className="mb-6 mt-1 text-center text-sm text-muted">
          Creating meetups requires the Organizer or Admin role on your DevMeet Egypt account.
        </Text>
        <NeonButton title="Go Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const handleSubmit = async (payload: CreateActivityBody) => {
    try {
      const resp = await createActivity(payload).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const createdId = resp.data;
      Alert.alert('Meetup Published', 'Your event is now live on DevMeet Egypt.', [
        {
          text: 'View Event',
          onPress: () =>
            router.replace(createdId ? (`/activities/${createdId}` as never) : '/(tabs)'),
        },
      ]);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ??
        'Could not create meetup. Verify you have Organizer or Admin role.';
      Alert.alert('Create Failed', msg);
    }
  };

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-row items-center gap-3 px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-surface"
        >
          <ArrowLeft size={18} color="#FFFFFF" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-white">Create Meetup</Text>
          <Text className="text-xs text-muted">Organizer Studio</Text>
        </View>
      </View>

      <EventForm
        submitLabel="Publish Meetup"
        isSubmitting={isLoading}
        onSubmit={handleSubmit}
      />
    </View>
  );
}

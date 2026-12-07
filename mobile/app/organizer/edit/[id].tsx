import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, ShieldAlert } from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { NeonSkeleton } from '@/components/common/NeonSkeleton';
import { EventForm } from '@/components/organizer/EventForm';
import {
  useEditActivityMutation,
  useGetActivityQuery,
  type CreateActivityBody,
} from '@/store/api/endpoints/activitiesApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { colors } from '@/theme/tokens';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { data: meResp, isLoading: isMeLoading } = useGetCurrentUserQuery(undefined, {
    skip: !isSignedIn,
  });
  const roles = meResp?.data?.roles ?? [];
  const canOrganize = Boolean(isSignedIn && (roles.includes('Organizer') || roles.includes('Admin')));

  const { data: resp, isLoading } = useGetActivityQuery(id ?? '', {
    skip: !id || !canOrganize,
  });
  const [editActivity, { isLoading: isSaving }] = useEditActivityMutation();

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
          Editing meetups requires the Organizer or Admin role on your DevMeet Egypt account.
        </Text>
        <NeonButton title="Go Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const activity = resp?.data;

  const handleSubmit = async (payload: CreateActivityBody) => {
    if (!id) return;
    try {
      await editActivity({ id, body: payload }).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Meetup Updated', 'Attendees will be notified of key changes.', [
        { text: 'Back to Event', onPress: () => router.back() },
      ]);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ??
        'Update failed. Capacity cannot shrink below confirmed + pending checkouts.';
      Alert.alert('Update Failed', msg);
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
          <Text className="text-lg font-bold text-white">Edit Meetup</Text>
          <Text className="text-xs text-muted">Advisory-locked capacity guard</Text>
        </View>
      </View>

      {isLoading || !activity ? (
        <View className="gap-3 px-4 pt-4">
          <NeonSkeleton className="h-40 w-full rounded-2xl" />
          <NeonSkeleton className="h-12 w-full rounded-xl" />
          <NeonSkeleton className="h-28 w-full rounded-xl" />
        </View>
      ) : (
        <EventForm
          initialValues={{
            title: activity.title,
            description: activity.description,
            category: activity.category,
            date: activity.date,
            city: activity.city,
            venue: activity.venue,
            latitude: activity.latitude,
            longitude: activity.longitude,
            level: activity.level,
            price: activity.price,
            currency: activity.currency,
            maxCapacity: activity.maxCapacity ?? undefined,
            tags: activity.tags,
            image: activity.image ?? undefined,
          }}
          submitLabel="Save Changes"
          isSubmitting={isSaving}
          onSubmit={handleSubmit}
        />
      )}
    </View>
  );
}

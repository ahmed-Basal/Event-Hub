import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ArrowLeft } from 'lucide-react-native';
import { EventForm } from '@/components/organizer/EventForm';
import {
  useCreateActivityMutation,
  type CreateActivityBody,
} from '@/store/api/endpoints/activitiesApi';

export default function CreateEventScreen() {
  const router = useRouter();
  const [createActivity, { isLoading }] = useCreateActivityMutation();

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

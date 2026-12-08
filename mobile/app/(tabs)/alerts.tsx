import React from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { FlashList } from '@shopify/flash-list';
import { Bell, CheckCheck } from 'lucide-react-native';
import { formatDistanceToNow } from 'date-fns';
import { NeonButton } from '@/components/common/NeonButton';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '@/store/api/endpoints/notificationsApi';
import type { NotificationDto } from '@/store/api/types';
import { colors } from '@/theme/tokens';

export default function AlertsScreen() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { data, isFetching, refetch } = useGetNotificationsQuery(undefined, {
    skip: !isSignedIn,
  });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();

  const rawNotifs = data?.data;
  const notifications: NotificationDto[] = isSignedIn
    ? Array.isArray(rawNotifs?.items)
      ? rawNotifs.items
      : Array.isArray(rawNotifs)
        ? rawNotifs
        : []
    : [];

  if (!isSignedIn) {
    return (
      <View className="flex-1 items-center justify-center bg-bg px-6">
        <Bell size={36} color={colors.textDim} />
        <Text className="mt-3 text-lg font-bold text-white">Sign in for Live Alerts</Text>
        <Text className="mb-6 mt-1 text-center text-xs text-muted">
          Get instant notifications for FIFO waitlist promotions, RSVP confirmations, and event updates.
        </Text>
        <NeonButton
          title="Sign In"
          onPress={() => router.push('/(auth)/sign-in')}
          className="w-full max-w-xs"
        />
      </View>
    );
  }

  const renderItem = ({ item }: { item: NotificationDto }) => (
    <Pressable
      onPress={() => {
        if (!item.isRead) void markRead(item.id);
      }}
      className={`mx-4 mb-2.5 rounded-2xl border p-4 ${
        item.isRead ? 'border-white/5 bg-surface/60' : 'border-primary/40 bg-surface'
      }`}
    >
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-[11px] font-bold uppercase text-primary">{item.type}</Text>
        <Text className="text-[11px] text-dim">
          {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
        </Text>
      </View>
      <Text className="text-sm text-white">{item.message}</Text>
    </Pressable>
  );

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-row items-center justify-between px-4 pb-3 pt-4">
        <View>
          <Text className="text-xl font-bold text-white">Alerts</Text>
          <Text className="text-xs text-muted">Waitlist promotions, reminders &amp; updates</Text>
        </View>
        {notifications.some((n) => !n.isRead) ? (
          <Pressable
            onPress={() => void markAllRead()}
            className="flex-row items-center gap-1 rounded-full border border-white/10 bg-surface px-3 py-1.5"
          >
            <CheckCheck size={14} color={colors.accent} />
            <Text className="text-xs font-semibold text-accent">Mark all</Text>
          </Pressable>
        ) : null}
      </View>

      <FlashList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View className="items-center px-6 py-16">
            <Bell size={32} color={colors.textDim} />
            <Text className="mt-3 text-base font-semibold text-white">All caught up</Text>
            <Text className="mt-1 text-center text-xs text-muted">
              Push &amp; live alerts will show up here.
            </Text>
          </View>
        }
      />
    </View>
  );
}

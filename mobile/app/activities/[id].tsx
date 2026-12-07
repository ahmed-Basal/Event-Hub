import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  CalendarPlus,
  Edit3,
  MapPin,
  Navigation,
  Share2,
  Users,
} from 'lucide-react-native';
import { format } from 'date-fns';
import { LiveQaChat } from '@/components/activities/LiveQaChat';
import { NeonButton } from '@/components/common/NeonButton';
import { NeonSkeleton } from '@/components/common/NeonSkeleton';
import { SmartCheckoutModal } from '@/components/payments/SmartCheckoutModal';
import {
  useGetActivityQuery,
  useToggleAttendanceMutation,
} from '@/store/api/endpoints/activitiesApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { useToggleFollowMutation } from '@/store/api/endpoints/profilesApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toggleBookmark } from '@/store/slices/preferencesSlice';
import { colors } from '@/theme/tokens';
import { resolveMediaUrl } from '@/utils/mediaUrl';
import { addEventToNativeCalendar, openVenueDirections } from '@/utils/nativeActions';

type DetailTab = 'overview' | 'attendees' | 'qa';

export default function ActivityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isSignedIn } = useAuth();

  const { data: resp, isLoading, refetch } = useGetActivityQuery(id ?? '', { skip: !id });
  const { data: userResp } = useGetCurrentUserQuery(undefined, { skip: !isSignedIn });
  const [toggleAttendance, { isLoading: isToggling }] = useToggleAttendanceMutation();
  const [toggleFollow] = useToggleFollowMutation();

  const bookmarkedIds = useAppSelector((s) => s.preferences.bookmarkedActivityIds);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const activity = resp?.data;
  const currentUser = userResp?.data;

  const isHost = useMemo(() => {
    if (!activity || !currentUser) return false;
    return (
      activity.hostUsername?.toLowerCase() === currentUser.username.toLowerCase() ||
      currentUser.roles.includes('Admin')
    );
  }, [activity, currentUser]);

  const isGoing = useMemo(() => {
    if (!activity || !currentUser) return false;
    return activity.attendees.some(
      (a) => a.username.toLowerCase() === currentUser.username.toLowerCase()
    );
  }, [activity, currentUser]);

  if (isLoading || !activity) {
    return (
      <View className="flex-1 bg-bg px-4 pt-6">
        <NeonSkeleton className="mb-4 h-52 w-full rounded-2xl" />
        <NeonSkeleton className="mb-3 h-8 w-3/4 rounded-xl" />
        <NeonSkeleton className="h-40 w-full rounded-2xl" />
      </View>
    );
  }

  const coverUrl = resolveMediaUrl(activity.image);
  const isBookmarked = bookmarkedIds.includes(activity.id);
  const isPaid = activity.price > 0;
  const isFull =
    typeof activity.maxCapacity === 'number' &&
    activity.attendees.length >= activity.maxCapacity;

  const handleShare = async () => {
    const shareText = `${activity.title} — ${activity.venue}, ${activity.city}\nhttps://devmeet-egypt-web.azurewebsites.net/activities/${activity.slug || activity.id}`;
    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareText);
          Alert.alert('Link Copied', 'Meetup details copied to your clipboard.');
          return;
        }
      } catch {
        // fall through to alert
      }
      Alert.alert(activity.title, shareText);
      return;
    }

    await Share.share({
      title: activity.title,
      message: shareText,
    });
  };

  const handleAddCalendar = async () => {
    const res = await addEventToNativeCalendar({
      title: activity.title,
      startDate: new Date(activity.date),
      location: `${activity.venue}, ${activity.city}`,
      notes: activity.description,
    });
    if (res.added) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(res.added ? 'Saved to Calendar' : 'Calendar', res.message);
  };

  const handlePrimaryAction = async () => {
    if (!isSignedIn) {
      router.push('/(auth)/sign-in');
      return;
    }

    if (isPaid && !isGoing && !isHost) {
      setCheckoutOpen(true);
      return;
    }

    try {
      await toggleAttendance(activity.id).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void refetch();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ?? 'Could not update attendance.';
      Alert.alert('RSVP Error', msg);
    }
  };

  const primaryButtonTitle = activity.isCancelled
    ? 'Event Cancelled'
    : isHost
      ? 'Manage / Edit Event'
      : isGoing
        ? 'Cancel RSVP'
        : activity.isWaitlisted
          ? 'Leave Waitlist'
          : isPaid
            ? `Buy Ticket · ${activity.price} ${activity.currency.toUpperCase()}`
            : isFull
              ? 'Join FIFO Waitlist'
              : 'RSVP Free';

  return (
    <View className="flex-1 bg-bg">
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-surface"
        >
          <ArrowLeft size={18} color="#FFFFFF" />
        </Pressable>
        <View className="flex-row items-center gap-2">
          {isHost ? (
            <Pressable
              onPress={() => router.push(`/organizer/edit/${activity.id}` as never)}
              className="h-10 w-10 items-center justify-center rounded-xl border border-accent/40 bg-surface"
            >
              <Edit3 size={17} color={colors.accent} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              dispatch(toggleBookmark(activity.id));
            }}
            className="h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-surface"
          >
            <Bookmark
              size={17}
              color={isBookmarked ? colors.primary : colors.textMuted}
              fill={isBookmarked ? colors.primary : 'none'}
            />
          </Pressable>
          <Pressable
            onPress={handleShare}
            className="h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-surface"
          >
            <Share2 size={17} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>

      {/* Segmented Tabs */}
      <View className="mx-4 mb-3 flex-row rounded-xl border border-white/10 bg-surface p-1">
        {(
          [
            { key: 'overview', label: 'Overview' },
            { key: 'attendees', label: `Attendees (${activity.attendees.length})` },
            { key: 'qa', label: 'Live Q&A' },
          ] as { key: DetailTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              className={`flex-1 items-center rounded-lg py-2 ${active ? 'bg-primary' : ''}`}
            >
              <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-muted'}`}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab === 'qa' ? (
        <LiveQaChat activityId={activity.id} />
      ) : activeTab === 'attendees' ? (
        <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 32 }}>
          {activity.attendees.map((att) => (
            <View
              key={att.username}
              className="mb-2.5 flex-row items-center justify-between rounded-2xl border border-white/10 bg-surface p-3.5"
            >
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Text className="text-sm font-bold text-white">{att.displayName}</Text>
                  {att.isHost ? (
                    <View className="rounded-full bg-accent/20 px-2 py-0.5">
                      <Text className="text-[10px] font-bold text-accent">HOST</Text>
                    </View>
                  ) : null}
                </View>
                <Text className="text-xs text-muted">
                  @{att.username} · {att.followersCount} followers
                </Text>
              </View>
              {isSignedIn && currentUser?.username !== att.username ? (
                <Pressable
                  onPress={() => void toggleFollow(att.username)}
                  className={`rounded-lg border px-3 py-1.5 ${
                    att.following
                      ? 'border-white/15 bg-elevated'
                      : 'border-primary bg-primary/15'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      att.following ? 'text-muted' : 'text-primary'
                    }`}
                  >
                    {att.following ? 'Following' : 'Follow'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 32 }}>
          {coverUrl ? (
            <Image
              source={{ uri: coverUrl }}
              className="mb-4 h-48 w-full rounded-2xl bg-elevated"
              resizeMode="cover"
            />
          ) : null}

          <View className="mb-2 flex-row flex-wrap items-center gap-2">
            <View className="rounded-full bg-primary/15 px-3 py-1">
              <Text className="text-xs font-bold text-primary">{activity.category}</Text>
            </View>
            <View className="rounded-full bg-elevated px-3 py-1">
              <Text className="text-xs font-semibold text-muted">{activity.level}</Text>
            </View>
            {activity.isCancelled ? (
              <View className="rounded-full bg-danger/20 px-3 py-1">
                <Text className="text-xs font-bold text-danger">CANCELLED</Text>
              </View>
            ) : null}
            {activity.isWaitlisted ? (
              <View className="rounded-full bg-warning/20 px-3 py-1">
                <Text className="text-xs font-bold text-warning">WAITLISTED</Text>
              </View>
            ) : null}
          </View>

          <Text className="mb-3 text-2xl font-bold text-white">{activity.title}</Text>

          <View className="mb-4 gap-2.5 rounded-2xl border border-white/10 bg-surface p-4">
            <View className="flex-row items-center gap-2.5">
              <Calendar size={16} color={colors.primary} />
              <Text className="text-sm text-white">
                {format(new Date(activity.date), 'EEEE, MMM d, yyyy · h:mm a')}
              </Text>
            </View>
            <View className="flex-row items-center gap-2.5">
              <MapPin size={16} color={colors.accent} />
              <Text className="flex-1 text-sm text-white">
                {activity.venue}, {activity.city}
              </Text>
            </View>
            <View className="flex-row items-center gap-2.5">
              <Users size={16} color={colors.textMuted} />
              <Text className="text-xs text-muted">
                {activity.attendees.length}
                {activity.maxCapacity ? ` / ${activity.maxCapacity} seats` : ' attending'}
                {activity.waitlistCount > 0 ? ` · ${activity.waitlistCount} on waitlist` : ''}
              </Text>
            </View>
          </View>

          {/* Native OS Actions */}
          <View className="mb-5 flex-row gap-2.5">
            <Pressable
              onPress={handleAddCalendar}
              className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-white/10 bg-surface py-3"
            >
              <CalendarPlus size={16} color={colors.primary} />
              <Text className="text-xs font-semibold text-white">Add to Calendar</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void openVenueDirections(
                  activity.latitude,
                  activity.longitude,
                  `${activity.venue}, ${activity.city}`
                )
              }
              className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-white/10 bg-surface py-3"
            >
              <Navigation size={16} color={colors.accent} />
              <Text className="text-xs font-semibold text-white">Directions</Text>
            </Pressable>
          </View>

          <Text className="mb-2 text-sm font-bold text-white">About this meetup</Text>
          <Text className="mb-5 text-sm leading-6 text-muted">{activity.description}</Text>

          {activity.tags.length > 0 ? (
            <View className="mb-6 flex-row flex-wrap gap-2">
              {activity.tags.map((tag) => (
                <View key={tag} className="rounded-full border border-white/10 bg-surface px-3 py-1">
                  <Text className="text-xs text-muted">#{tag}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <NeonButton
            title={primaryButtonTitle}
            variant={isGoing ? 'danger' : 'primary'}
            disabled={activity.isCancelled}
            loading={isToggling}
            onPress={() => {
              if (isHost) {
                router.push(`/organizer/edit/${activity.id}` as never);
              } else {
                void handlePrimaryAction();
              }
            }}
          />
        </ScrollView>
      )}

      <SmartCheckoutModal
        visible={checkoutOpen}
        activity={activity}
        onClose={() => setCheckoutOpen(false)}
      />
    </View>
  );
}

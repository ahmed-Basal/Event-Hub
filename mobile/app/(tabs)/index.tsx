import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Bookmark, Calendar, MapPin, Search, Sparkles } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { NeonSkeleton } from '@/components/common/NeonSkeleton';
import { useGetActivitiesQuery } from '@/store/api/endpoints/activitiesApi';
import type { ActivityDto } from '@/store/api/types';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toggleBookmark } from '@/store/slices/preferencesSlice';
import { colors } from '@/theme/tokens';

export default function DiscoverScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { favoriteTracks, preferredCity, bookmarkedActivityIds, hapticsEnabled } = useAppSelector(
    (s) => s.preferences
  );
  const [search, setSearch] = useState('');
  const [forYouOnly, setForYouOnly] = useState(true);

  const { data, isLoading, isFetching, refetch } = useGetActivitiesQuery({
    pageNumber: 1,
    pageSize: 30,
    search: search.trim() || undefined,
    city: forYouOnly && preferredCity ? preferredCity : undefined,
  });

  const activities = useMemo(() => {
    const list = data?.data ?? [];
    if (!forYouOnly || favoriteTracks.length === 0) return list;
    const filtered = list.filter(
      (a) =>
        favoriteTracks.some(
          (t) =>
            a.category.toLowerCase().includes(t.toLowerCase()) ||
            a.tags.some((tag) => tag.toLowerCase().includes(t.toLowerCase()))
        )
    );
    return filtered.length > 0 ? filtered : list;
  }, [data?.data, forYouOnly, favoriteTracks]);

  const renderItem = ({ item }: { item: ActivityDto }) => {
    const isBookmarked = bookmarkedActivityIds.includes(item.id);
    const isFree = item.price <= 0;

    return (
      <Pressable
        onPress={() => router.push(`/activities/${item.id}` as never)}
        className="mx-4 mb-3.5 rounded-2xl border border-white/10 bg-surface p-4 active:opacity-90"
      >
        <View className="mb-2 flex-row items-center justify-between">
          <View className="rounded-full bg-primary/15 px-3 py-1">
            <Text className="text-[11px] font-semibold text-primary">{item.category}</Text>
          </View>
          <View className="flex-row items-center gap-3">
            <Text className={`text-xs font-bold ${isFree ? 'text-accent' : 'text-white'}`}>
              {isFree ? 'FREE' : `${item.price} ${item.currency.toUpperCase()}`}
            </Text>
            <Pressable
              onPress={() => {
                if (hapticsEnabled) void Haptics.selectionAsync();
                dispatch(toggleBookmark(item.id));
              }}
              hitSlop={8}
            >
              <Bookmark
                size={18}
                color={isBookmarked ? colors.primary : colors.textDim}
                fill={isBookmarked ? colors.primary : 'none'}
              />
            </Pressable>
          </View>
        </View>

        <Text className="mb-1.5 text-base font-bold text-white" numberOfLines={2}>
          {item.title}
        </Text>

        <View className="mb-2 flex-row items-center gap-1.5">
          <Calendar size={13} color={colors.textMuted} />
          <Text className="text-xs text-muted">
            {format(new Date(item.date), 'EEE, MMM d · h:mm a')}
          </Text>
        </View>

        <View className="flex-row items-center justify-between">
          <View className="flex-1 flex-row items-center gap-1.5">
            <MapPin size={13} color={colors.accent} />
            <Text className="flex-1 text-xs text-muted" numberOfLines={1}>
              {item.venue}, {item.city}
            </Text>
          </View>
          <Text className="text-xs font-medium text-dim">
            {item.attendees?.length ?? 0}
            {item.maxCapacity ? `/${item.maxCapacity}` : ''} going
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View className="flex-1 bg-bg">
      <View className="px-4 pb-3 pt-4">
        <View className="mb-3 flex-row items-center justify-between">
          <View>
            <Text className="text-xl font-bold text-white">DevMeet Egypt</Text>
            <Text className="text-xs text-muted">Discover developer meetups & summits</Text>
          </View>
          <Pressable
            onPress={() => {
              if (hapticsEnabled) void Haptics.selectionAsync();
              setForYouOnly((v) => !v);
            }}
            className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ${
              forYouOnly ? 'border-primary bg-primary/20' : 'border-white/10 bg-surface'
            }`}
          >
            <Sparkles size={13} color={forYouOnly ? colors.primary : colors.textMuted} />
            <Text className={`text-xs font-semibold ${forYouOnly ? 'text-primary' : 'text-muted'}`}>
              For You
            </Text>
          </Pressable>
        </View>

        <View className="flex-row items-center gap-2 rounded-xl border border-white/10 bg-surface px-3.5 py-2.5">
          <Search size={16} color={colors.textDim} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search .NET, React, Cairo, Smart Village..."
            placeholderTextColor={colors.textDim}
            className="flex-1 text-sm text-white"
          />
        </View>
      </View>

      {isLoading ? (
        <View className="gap-3 px-4 pt-2">
          <NeonSkeleton className="h-36 w-full rounded-2xl" />
          <NeonSkeleton className="h-36 w-full rounded-2xl" />
          <NeonSkeleton className="h-36 w-full rounded-2xl" />
        </View>
      ) : (
        <FlashList
          data={activities}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          refreshControl={
            <RefreshControl
              refreshing={isFetching && !isLoading}
              onRefresh={() => {
                void refetch();
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View className="items-center px-6 py-16">
              <Text className="mb-1 text-base font-semibold text-white">No meetups found</Text>
              <Text className="text-center text-xs text-muted">
                Try clearing your search or toggling off &quot;For You&quot;.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

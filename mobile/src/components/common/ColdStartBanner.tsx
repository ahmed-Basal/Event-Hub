import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAppSelector } from '@/store/hooks';
import { colors } from '@/theme/tokens';

export function ColdStartBanner() {
  const isServerWaking = useAppSelector((s) => s.network.isServerWaking);

  if (!isServerWaking) return null;

  return (
    <View
      testID="cold-start-banner"
      className="mx-4 mt-2 flex-row items-center gap-3 rounded-xl border border-primary/40 bg-surface px-4 py-3"
    >
      <ActivityIndicator size="small" color={colors.primary} />
      <View className="flex-1">
        <Text className="text-xs font-semibold text-white">
          Waking up DevMeet Azure servers...
        </Text>
        <Text className="text-[11px] text-muted">
          Free-tier SQL & API resume in 15–30s on first request.
        </Text>
      </View>
    </View>
  );
}

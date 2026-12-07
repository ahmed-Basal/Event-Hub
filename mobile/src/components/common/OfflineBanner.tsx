import React from 'react';
import { Text, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { useAppSelector } from '@/store/hooks';
import { colors } from '@/theme/tokens';

export function OfflineBanner() {
  const isConnected = useAppSelector((s) => s.network.isConnected);
  const pendingCount = useAppSelector(
    (s) => s.offlineCheckIn.queue.filter((q) => q.status === 'pending' || q.status === 'failed').length
  );

  if (isConnected && pendingCount === 0) return null;

  return (
    <View
      testID="offline-banner"
      className="mx-4 mt-2 flex-row items-center gap-3 rounded-xl border border-warning/40 bg-surface px-4 py-2.5"
    >
      <WifiOff size={16} color={colors.warning} />
      <View className="flex-1">
        <Text className="text-xs font-semibold text-warning">
          {!isConnected ? 'Offline Mode — Cached Tickets Available' : 'Pending Check-In Sync'}
        </Text>
        {pendingCount > 0 ? (
          <Text className="text-[11px] text-muted">
            {pendingCount} scanned ticket{pendingCount === 1 ? '' : 's'} queued for auto-sync.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

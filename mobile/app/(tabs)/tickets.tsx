import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import QRCode from 'react-native-qrcode-svg';
import * as Brightness from 'expo-brightness';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@clerk/clerk-expo';
import { Maximize2, QrCode, Sun, Ticket, X } from 'lucide-react-native';
import { format } from 'date-fns';
import { NeonButton } from '@/components/common/NeonButton';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { useGetMyOrdersQuery } from '@/store/api/endpoints/paymentsApi';
import type { TicketOrderDto } from '@/store/api/types';
import { useAppSelector } from '@/store/hooks';
import { colors } from '@/theme/tokens';

export default function TicketsScreen() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const cachedOrders = useAppSelector((s) => s.ticketsCache.orders);
  const lastSyncedAt = useAppSelector((s) => s.ticketsCache.lastSyncedAt);
  const { data, isFetching, refetch } = useGetMyOrdersQuery(undefined, { skip: !isSignedIn });
  const { data: userResp } = useGetCurrentUserQuery(undefined, { skip: !isSignedIn });

  const [activeTicket, setActiveTicket] = useState<TicketOrderDto | null>(null);
  const previousBrightnessRef = useRef<number | null>(null);

  const roles = userResp?.data?.roles ?? [];
  const canScanQr = roles.includes('Organizer') || roles.includes('Admin');
  const orders = data?.data ?? cachedOrders;

  // Automatically boost screen brightness when displaying a QR pass at the venue door
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let mounted = true;
    if (activeTicket) {
      (async () => {
        try {
          const current = await Brightness.getBrightnessAsync();
          if (mounted) previousBrightnessRef.current = current;
          await Brightness.setBrightnessAsync(1);
        } catch {
          // Ignore brightness permission errors on unsupported devices
        }
      })();
    } else if (previousBrightnessRef.current !== null) {
      const restore = previousBrightnessRef.current;
      previousBrightnessRef.current = null;
      void Brightness.setBrightnessAsync(restore).catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, [activeTicket]);

  const renderTicket = ({ item }: { item: TicketOrderDto }) => (
    <Pressable
      onPress={() => {
        if (item.checkInCode) {
          void Haptics.selectionAsync();
          setActiveTicket(item);
        }
      }}
      className="mx-4 mb-4 rounded-2xl border border-white/10 bg-surface p-4"
    >
      <View className="mb-3 flex-row items-center justify-between">
        <View className="rounded-full bg-accent/15 px-3 py-1">
          <Text className="text-[11px] font-bold text-accent">{item.status.toUpperCase()}</Text>
        </View>
        <Text className="text-xs font-semibold text-muted">
          {item.amount} {item.currency.toUpperCase()}
        </Text>
      </View>

      <Text className="mb-1 text-base font-bold text-white">{item.activityTitle}</Text>
      <Text className="mb-3 text-xs text-muted">
        {item.paidAt
          ? `Paid ${format(new Date(item.paidAt), 'EEE, MMM d · h:mm a')}`
          : `Ordered ${format(new Date(item.createdAt), 'EEE, MMM d · h:mm a')}`}
        {item.checkedInAtUtc ? ' · Checked In' : ''}
      </Text>

      {item.checkInCode ? (
        <View className="items-center rounded-xl bg-white p-4">
          <QRCode value={item.checkInCode} size={136} />
          <Text className="mt-2 font-mono text-xs font-bold text-slate-900">
            {item.checkInCode}
          </Text>
          <View className="mt-2 flex-row items-center gap-1">
            <Maximize2 size={12} color="#0EA5E9" />
            <Text className="text-[11px] font-semibold text-sky-600">
              Tap for Bright Door Pass
            </Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-row items-center justify-between px-4 pb-3 pt-4">
        <View>
          <Text className="text-xl font-bold text-white">My Tickets</Text>
          <Text className="text-xs text-muted">
            Offline Wallet Ready{lastSyncedAt ? ` · Synced ${format(new Date(lastSyncedAt), 'h:mm a')}` : ''}
          </Text>
        </View>
        {canScanQr ? (
          <Pressable
            onPress={() => router.push('/organizer/scanner' as never)}
            className="flex-row items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2"
          >
            <QrCode size={15} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">Scan QR</Text>
          </Pressable>
        ) : null}
      </View>

      <FlashList
        data={orders}
        keyExtractor={(item) => item.id}
        renderItem={renderTicket}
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
            <Ticket size={32} color={colors.textDim} />
            <Text className="mt-3 text-base font-semibold text-white">No tickets yet</Text>
            <Text className="mb-5 mt-1 text-center text-xs text-muted">
              {isSignedIn
                ? 'Your paid & free meetup QR passes will appear here offline.'
                : 'Sign in to access your QR ticket wallet offline at the venue door.'}
            </Text>
            {!isSignedIn ? (
              <NeonButton
                title="Sign In to View Tickets"
                onPress={() => router.push('/(auth)/sign-in')}
              />
            ) : null}
          </View>
        }
      />

      {/* Fullscreen High-Brightness Door Pass Modal */}
      <Modal
        visible={Boolean(activeTicket)}
        animationType="fade"
        transparent
        onRequestClose={() => setActiveTicket(null)}
      >
        <View className="flex-1 items-center justify-center bg-bg/95 px-6">
          <Pressable
            onPress={() => setActiveTicket(null)}
            className="absolute right-6 top-14 h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-surface"
          >
            <X size={20} color="#FFFFFF" />
          </Pressable>

          <View className="mb-4 flex-row items-center gap-2 rounded-full bg-warning/20 px-3.5 py-1.5">
            <Sun size={14} color={colors.warning} />
            <Text className="text-xs font-semibold text-warning">Max Brightness Active</Text>
          </View>

          {activeTicket?.checkInCode ? (
            <View className="w-full items-center rounded-3xl bg-white p-6">
              <Text className="mb-1 text-center text-base font-bold text-slate-900">
                {activeTicket.activityTitle}
              </Text>
              <Text className="mb-5 text-xs font-medium text-slate-500">
                Present this pass at venue check-in
              </Text>
              <QRCode value={activeTicket.checkInCode} size={230} />
              <Text className="mt-5 font-mono text-base font-bold tracking-wider text-slate-900">
                {activeTicket.checkInCode}
              </Text>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

import React, { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, CreditCard, ShieldCheck, X } from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { useStripeBridge } from '@/components/payments/useStripeBridge';
import {
  useCreateMobilePaymentIntentMutation,
  useSandboxCompleteOrderMutation,
} from '@/store/api/endpoints/paymentsApi';
import type { ActivityDto, MobilePaymentIntentResult } from '@/store/api/types';
import { useAppDispatch } from '@/store/hooks';
import { baseApi } from '@/store/api/baseApi';
import { colors } from '@/theme/tokens';

interface SmartCheckoutModalProps {
  visible: boolean;
  activity: ActivityDto;
  onClose: () => void;
}

function generateIdempotencyKey(activityId: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `mob-${activityId.slice(0, 12)}-${Date.now()}-${rand}`;
}

export function SmartCheckoutModal({ visible, activity, onClose }: SmartCheckoutModalProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { initPaymentSheet, presentPaymentSheet } = useStripeBridge();
  const [createIntent, { isLoading: isCreating }] = useCreateMobilePaymentIntentMutation();
  const [sandboxComplete, { isLoading: isCompleting }] = useSandboxCompleteOrderMutation();

  const [sandboxIntent, setSandboxIntent] = useState<MobilePaymentIntentResult | null>(null);
  const [idempotencyKey] = useState(() => generateIdempotencyKey(activity.id));
  const [error, setError] = useState<string | null>(null);
  const [succeededCode, setSucceededCode] = useState<string | null>(null);

  const handleStartCheckout = async () => {
    setError(null);
    try {
      const response = await createIntent({
        activityId: activity.id,
        idempotencyKey,
      }).unwrap();

      const payload = response.data;
      if (!payload) {
        setError(response.message ?? 'Could not initialize payment.');
        return;
      }

      if (payload.isSandbox) {
        setSandboxIntent(payload);
        return;
      }

      const initRes = await initPaymentSheet({
        merchantDisplayName: 'DevMeet Egypt',
        customerId: payload.customerId ?? undefined,
        customerEphemeralKeySecret: payload.ephemeralKeySecret ?? undefined,
        paymentIntentClientSecret: payload.clientSecret,
        allowsDelayedPaymentMethods: false,
        defaultBillingDetails: {},
        appearance: {
          colors: {
            primary: colors.primary,
            background: colors.surface,
            componentBackground: colors.surfaceElevated,
            componentText: colors.text,
            primaryText: colors.text,
            secondaryText: colors.textMuted,
          },
        },
      });

      if (initRes.error) {
        setError(initRes.error.message);
        return;
      }

      const presentRes = await presentPaymentSheet();
      if (presentRes.error) {
        if (presentRes.error.code !== 'Canceled') {
          setError(presentRes.error.message);
        }
        return;
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      dispatch(baseApi.util.invalidateTags(['Tickets', 'Activities', { type: 'Activity', id: activity.id }]));
      Alert.alert(
        'Payment Confirmed',
        'Your ticket is being finalized and will appear in My Tickets immediately.',
        [
          {
            text: 'View My Tickets',
            onPress: () => {
              onClose();
              router.push('/(tabs)/tickets');
            },
          },
        ]
      );
    } catch (err: unknown) {
      const apiMsg =
        (err as { data?: { message?: string } })?.data?.message ??
        (err instanceof Error ? err.message : 'Checkout failed. Please try again.');
      setError(apiMsg);
    }
  };

  const handleCompleteSandbox = async () => {
    if (!sandboxIntent) return;
    setError(null);
    try {
      const result = await sandboxComplete(sandboxIntent.orderId).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSucceededCode(result.data?.checkInCode ?? `DEVMEET-${sandboxIntent.orderId.slice(0, 8).toUpperCase()}`);
    } catch (err: unknown) {
      const apiMsg =
        (err as { data?: { message?: string } })?.data?.message ??
        'Sandbox completion failed.';
      setError(apiMsg);
    }
  };

  const handleResetAndClose = () => {
    setSandboxIntent(null);
    setError(null);
    setSucceededCode(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleResetAndClose}>
      <View className="flex-1 justify-end bg-black/70">
        <View className="rounded-t-3xl border-t border-white/15 bg-surface px-6 pb-8 pt-5">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <CreditCard size={20} color={colors.primary} />
              <Text className="text-lg font-bold text-white">Ticket Checkout</Text>
            </View>
            <Pressable onPress={handleResetAndClose} hitSlop={10}>
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <View className="mb-4 rounded-2xl border border-white/10 bg-elevated p-4">
            <Text className="mb-1 text-base font-bold text-white" numberOfLines={2}>
              {activity.title}
            </Text>
            <Text className="mb-3 text-xs text-muted">
              {activity.venue}, {activity.city}
            </Text>
            <View className="flex-row items-center justify-between border-t border-white/10 pt-3">
              <Text className="text-xs font-medium text-muted">1 × Standard Ticket</Text>
              <Text className="text-lg font-bold text-primary">
                {activity.price} {activity.currency.toUpperCase()}
              </Text>
            </View>
          </View>

          {error ? (
            <View className="mb-4 rounded-xl border border-danger/40 bg-danger/10 p-3">
              <Text className="text-xs text-danger">{error}</Text>
            </View>
          ) : null}

          {succeededCode ? (
            <View className="items-center rounded-2xl border border-success/40 bg-success/10 p-5">
              <CheckCircle2 size={36} color={colors.success} />
              <Text className="mt-2 text-base font-bold text-white">Ticket Confirmed!</Text>
              <Text className="mt-1 font-mono text-sm font-bold text-accent">{succeededCode}</Text>
              <Text className="mb-4 mt-1 text-center text-xs text-muted">
                Saved to your offline QR Wallet for fast door check-in.
              </Text>
              <NeonButton
                title="Open My Tickets"
                onPress={() => {
                  handleResetAndClose();
                  router.push('/(tabs)/tickets');
                }}
                className="w-full"
              />
            </View>
          ) : sandboxIntent ? (
            <View>
              <View className="mb-4 rounded-xl border border-accent/40 bg-accent/10 p-3.5">
                <Text className="mb-1 text-xs font-bold text-accent">
                  SANDBOX DEMO MODE (AZURE $0/MO)
                </Text>
                <Text className="text-xs text-muted">
                  Seat reserved for 30 minutes (Order #{sandboxIntent.orderId.slice(0, 8)}). Complete demo payment below to generate a real DEVMEET-* QR pass without charging any card.
                </Text>
              </View>
              <NeonButton
                title={`Complete Demo Payment (${sandboxIntent.amount} ${sandboxIntent.currency.toUpperCase()})`}
                onPress={handleCompleteSandbox}
                loading={isCompleting}
              />
            </View>
          ) : (
            <View>
              <View className="mb-4 flex-row items-center gap-2">
                <ShieldCheck size={16} color={colors.accent} />
                <Text className="flex-1 text-xs text-muted">
                  Protected by advisory seat locks &amp; idempotent checkout. Zero overbooking.
                </Text>
              </View>
              <NeonButton
                title={`Proceed to Pay ${activity.price} ${activity.currency.toUpperCase()}`}
                onPress={handleStartCheckout}
                loading={isCreating}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

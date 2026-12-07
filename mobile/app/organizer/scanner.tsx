import React, { useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Flashlight,
  FlashlightOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { NeonSkeleton } from '@/components/common/NeonSkeleton';
import { API_BASE_URL, getAuthToken } from '@/store/api/baseApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { useCheckInTicketMutation } from '@/store/api/endpoints/paymentsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  clearCompleted,
  enqueueCheckIn,
  syncOfflineCheckInQueue,
} from '@/store/slices/offlineCheckInSlice';
import { colors } from '@/theme/tokens';

interface ScanFeedback {
  kind: 'success' | 'queued' | 'error';
  code: string;
  title: string;
  subtitle: string;
}

export default function ProQrScannerScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isSignedIn } = useAuth();
  const { data: meResp, isLoading: isMeLoading } = useGetCurrentUserQuery(undefined, {
    skip: !isSignedIn,
  });
  const [permission, requestPermission] = useCameraPermissions();
  const [checkInTicket] = useCheckInTicketMutation();

  const roles = meResp?.data?.roles ?? [];
  const canScan = Boolean(isSignedIn && (roles.includes('Organizer') || roles.includes('Admin')));

  const isConnected = useAppSelector((s) => s.network.isConnected);
  const { queue, isSyncing } = useAppSelector((s) => s.offlineCheckIn);

  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [sessionCount, setSessionCount] = useState(0);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const processCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;

    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.at < 2000) {
      return;
    }
    lastScanRef.current = { code, at: now };

    if (!isConnected) {
      dispatch(enqueueCheckIn({ checkInCode: code }));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setSessionCount((c) => c + 1);
      setFeedback({
        kind: 'queued',
        code,
        title: 'Queued Offline',
        subtitle: 'Saved locally in MMKV and will auto-sync when online.',
      });
      return;
    }

    try {
      const resp = await checkInTicket({ checkInCode: code }).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSessionCount((c) => c + 1);
      setFeedback({
        kind: 'success',
        code,
        title: `Checked In: ${resp.data?.attendeeDisplayName ?? 'Attendee'}`,
        subtitle: `Verified live (${code})`,
      });
    } catch (err: unknown) {
      const status = (err as { status?: number | string })?.status;
      if (status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR' || status === 503 || status === 504) {
        dispatch(enqueueCheckIn({ checkInCode: code }));
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setSessionCount((c) => c + 1);
        setFeedback({
          kind: 'queued',
          code,
          title: 'Network Slow — Queued Offline',
          subtitle: 'Ticket saved to retry queue with idempotency protection.',
        });
        return;
      }

      const apiMsg =
        (err as { data?: { message?: string } })?.data?.message ??
        'Invalid or already checked-in ticket.';
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setFeedback({
        kind: 'error',
        code,
        title: 'Check-In Rejected',
        subtitle: apiMsg,
      });
    }
  };

  const handleBarCodeScanned = (result: BarcodeScanningResult) => {
    if (result.data) {
      void processCode(result.data);
    }
  };

  const handleManualSync = () => {
    void dispatch(
      syncOfflineCheckInQueue({
        apiUrl: API_BASE_URL,
        getToken: getAuthToken,
      })
    );
  };

  if (isSignedIn && isMeLoading) {
    return (
      <View className="flex-1 bg-bg px-4 pt-6">
        <NeonSkeleton className="mb-4 h-12 w-2/3 rounded-xl" />
        <NeonSkeleton className="h-56 w-full rounded-3xl" />
      </View>
    );
  }

  if (!canScan) {
    return (
      <View className="flex-1 items-center justify-center bg-bg px-6">
        <ShieldAlert size={40} color={colors.danger} />
        <Text className="mt-3 text-xl font-bold text-white">Organizer Access Required</Text>
        <Text className="mb-6 mt-1 text-center text-sm text-muted">
          The Pro QR Door Scanner requires the Organizer or Admin role.
        </Text>
        <NeonButton title="Go Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const isWeb = Platform.OS === 'web';
  const cameraReady = !isWeb && Boolean(permission?.granted);
  const pendingCount = queue.filter((q) => q.status === 'pending' || q.status === 'failed').length;

  return (
    <View className="flex-1 bg-bg">
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-surface"
          >
            <ArrowLeft size={18} color="#FFFFFF" />
          </Pressable>
          <View>
            <Text className="text-base font-bold text-white">Pro QR Door Scanner</Text>
            <Text className="text-xs text-muted">
              Session: {sessionCount} scanned · {pendingCount} queued
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => setTorchOn((t) => !t)}
          className={`h-10 w-10 items-center justify-center rounded-xl border ${
            torchOn ? 'border-warning bg-warning/20' : 'border-white/10 bg-surface'
          }`}
        >
          {torchOn ? (
            <Flashlight size={18} color={colors.warning} />
          ) : (
            <FlashlightOff size={18} color={colors.textMuted} />
          )}
        </Pressable>
      </View>

      {/* Camera Viewfinder (with Web / Manual-Fallback Support) */}
      <View className="mx-4 h-56 overflow-hidden rounded-3xl border border-primary/40 bg-surface">
        {cameraReady ? (
          <>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              enableTorch={torchOn}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarCodeScanned}
            />
            <View
              pointerEvents="none"
              className="absolute inset-0 items-center justify-center"
            >
              <View className="h-40 w-40 rounded-2xl border-2 border-primary" />
            </View>
          </>
        ) : (
          <View className="flex-1 items-center justify-center px-6">
            <Camera size={28} color={colors.primary} />
            <Text className="mt-2 text-sm font-bold text-white">
              {isWeb ? 'Web Preview · Manual Door Check-In' : 'Camera Permission Needed'}
            </Text>
            <Text className="mb-3 mt-1 text-center text-xs text-muted">
              {isWeb
                ? 'Type any DEVMEET-* pass code below to test live or offline-queued check-in.'
                : 'Grant camera permission to scan QR passes or enter a code manually below.'}
            </Text>
            {!isWeb ? (
              <NeonButton
                title="Grant Camera Permission"
                onPress={() => void requestPermission()}
              />
            ) : null}
          </View>
        )}
      </View>

      {/* Live Scan Feedback Banner */}
      {feedback ? (
        <View
          className={`mx-4 mt-3 flex-row items-center gap-3 rounded-2xl border p-3.5 ${
            feedback.kind === 'success'
              ? 'border-success/50 bg-success/15'
              : feedback.kind === 'queued'
                ? 'border-warning/50 bg-warning/15'
                : 'border-danger/50 bg-danger/15'
          }`}
        >
          {feedback.kind === 'success' ? (
            <CheckCircle2 size={22} color={colors.success} />
          ) : feedback.kind === 'queued' ? (
            <Clock size={22} color={colors.warning} />
          ) : (
            <XCircle size={22} color={colors.danger} />
          )}
          <View className="flex-1">
            <Text className="text-sm font-bold text-white">{feedback.title}</Text>
            <Text className="text-xs text-muted">{feedback.subtitle}</Text>
          </View>
        </View>
      ) : null}

      {/* Manual Code Fallback */}
      <View className="mx-4 mt-3 flex-row gap-2">
        <TextInput
          value={manualCode}
          onChangeText={setManualCode}
          autoCapitalize="characters"
          placeholder="Manual code (DEVMEET-...)"
          placeholderTextColor={colors.textDim}
          className="flex-1 rounded-xl border border-white/10 bg-surface px-3.5 py-2.5 font-mono text-xs text-white"
        />
        <NeonButton
          title="Check In"
          onPress={() => {
            void processCode(manualCode);
            setManualCode('');
          }}
        />
      </View>

      {/* Offline Queue Monitor */}
      <View className="mt-4 flex-1 px-4">
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-xs font-bold uppercase text-muted">
            Offline Sync Queue ({queue.length})
          </Text>
          <View className="flex-row gap-2">
            {pendingCount > 0 ? (
              <Pressable
                onPress={handleManualSync}
                disabled={isSyncing}
                className="flex-row items-center gap-1 rounded-lg bg-primary/20 px-2.5 py-1"
              >
                <RefreshCw size={12} color={colors.primary} />
                <Text className="text-[11px] font-bold text-primary">
                  {isSyncing ? 'Syncing...' : 'Sync Now'}
                </Text>
              </Pressable>
            ) : null}
            {queue.length > 0 ? (
              <Pressable
                onPress={() => dispatch(clearCompleted())}
                className="flex-row items-center gap-1 rounded-lg bg-elevated px-2.5 py-1"
              >
                <Trash2 size={12} color={colors.textMuted} />
                <Text className="text-[11px] text-muted">Clear Done</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <FlatList
          data={queue}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View className="mb-2 flex-row items-center justify-between rounded-xl border border-white/10 bg-surface px-3.5 py-2.5">
              <View className="flex-1">
                <Text className="font-mono text-xs font-bold text-white">{item.checkInCode}</Text>
                <Text className="text-[11px] text-muted">
                  {item.attendeeDisplayName ?? item.lastError ?? `Attempts: ${item.attempts}`}
                </Text>
              </View>
              <Text
                className={`text-[11px] font-bold uppercase ${
                  item.status === 'synced'
                    ? 'text-success'
                    : item.status === 'conflict' || item.status === 'failed'
                      ? 'text-danger'
                      : 'text-warning'
                }`}
              >
                {item.status}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <Text className="py-6 text-center text-xs text-dim">
              Offline scans will appear here automatically if venue internet drops.
            </Text>
          }
        />
      </View>
    </View>
  );
}

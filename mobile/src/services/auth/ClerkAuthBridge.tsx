import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useAuth } from '@clerk/expo';
import { API_BASE_URL, baseApi, setAuthTokenProvider } from '@/store/api/baseApi';
import { useRegisterPushTokenMutation } from '@/store/api/endpoints/notificationsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setConnected } from '@/store/slices/networkSlice';
import { syncOfflineCheckInQueue } from '@/store/slices/offlineCheckInSlice';

export function ClerkAuthBridge() {
  const { isSignedIn, getToken } = useAuth();
  const dispatch = useAppDispatch();
  const isConnected = useAppSelector((s) => s.network.isConnected);
  const [registerPushToken] = useRegisterPushTokenMutation();
  const registeredTokenRef = useRef<string | null>(null);
  const authRef = useRef({ isSignedIn, getToken });
  authRef.current = { isSignedIn, getToken };

  // Bind synchronously so the very first authenticated RTK Query call on the same render tick receives the JWT.
  setAuthTokenProvider(async () => {
    if (!authRef.current.isSignedIn) return null;
    return (await authRef.current.getToken()) ?? null;
  });

  useEffect(() => {
    if (isSignedIn) {
      dispatch(baseApi.util.invalidateTags(['Identity', 'Notifications', 'Tickets', 'Admin', 'AuditLogs']));
    }
  }, [isSignedIn, dispatch]);

  useEffect(() => {
    return () => {
      setAuthTokenProvider(null);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected ?? true);
      dispatch(setConnected(online));
      if (online && isSignedIn) {
        void dispatch(
          syncOfflineCheckInQueue({
            apiUrl: API_BASE_URL,
            getToken: async () => (await getToken()) ?? null,
          })
        );
      }
    });

    return () => unsubscribe();
  }, [dispatch, isSignedIn, getToken]);

  useEffect(() => {
    if (!isSignedIn || !isConnected || Platform.OS === 'web') return;

    let cancelled = false;
    (async () => {
      if (!Device.isDevice) return;
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted' || cancelled) return;

      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      const pushToken = (
        await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
      ).data;

      if (cancelled || !pushToken || registeredTokenRef.current === pushToken) return;
      registeredTokenRef.current = pushToken;

      const platform = Platform.OS === 'ios' ? 'ios' : 'android';
      await registerPushToken({
        token: pushToken,
        platform,
        deviceName: Device.modelName ?? undefined,
      }).unwrap();
    })().catch(() => {
      // Non-fatal if push registration is unavailable in simulator/dev
    });

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, isConnected, registerPushToken]);

  return null;
}

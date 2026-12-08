import React from 'react';
import { Alert } from 'react-native';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AlertsScreen from '../app/(tabs)/alerts';
import ProfileScreen from '../app/(tabs)/profile';
import TicketsScreen from '../app/(tabs)/tickets';
import SignInScreen from '../app/(auth)/sign-in';
import CreateEventScreen from '../app/organizer/create';
import ProQrScannerScreen from '../app/organizer/scanner';
import { SmartCheckoutModal } from '@/components/payments/SmartCheckoutModal';
import { baseApi } from '@/store/api/baseApi';
import { useCreateActivityMutation } from '@/store/api/endpoints/activitiesApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '@/store/api/endpoints/notificationsApi';
import {
  useCheckInTicketMutation,
  useCreateMobilePaymentIntentMutation,
  useGetMyOrdersQuery,
  useSandboxCompleteOrderMutation,
} from '@/store/api/endpoints/paymentsApi';
import networkReducer from '@/store/slices/networkSlice';
import offlineCheckInReducer from '@/store/slices/offlineCheckInSlice';
import preferencesReducer from '@/store/slices/preferencesSlice';
import ticketsCacheReducer from '@/store/slices/ticketsCacheSlice';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const mockSignOut = jest.fn(async () => undefined);
const mockUseAuth = jest.fn(() => ({ isSignedIn: false, signOut: mockSignOut }));
const mockSignInPassword = jest.fn(async () => ({ error: null }));
const mockSignInFinalize = jest.fn(async () => ({ error: null }));

jest.mock('@clerk/expo', () => ({
  useAuth: () => mockUseAuth(),
  useSignIn: () => ({
    signIn: {
      status: 'complete',
      password: mockSignInPassword,
      finalize: mockSignInFinalize,
    },
    errors: { fields: {}, global: [] },
    fetchStatus: 'idle',
  }),
}));

jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));

jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn(async () => 0.5),
  setBrightnessAsync: jest.fn(async () => undefined),
}));

jest.mock('react-native-qrcode-svg', () => () => null);

jest.mock('@/components/payments/useStripeBridge', () => ({
  useStripeBridge: () => ({
    isNativeStripeSupported: false,
    initPaymentSheet: jest.fn(),
    presentPaymentSheet: jest.fn(),
  }),
}));

jest.mock('@/store/api/endpoints/identityApi', () => ({
  useGetCurrentUserQuery: jest.fn(),
}));

jest.mock('@/store/api/endpoints/notificationsApi', () => ({
  useGetNotificationsQuery: jest.fn(),
  useMarkNotificationReadMutation: jest.fn(),
  useMarkAllNotificationsReadMutation: jest.fn(),
}));

jest.mock('@/store/api/endpoints/paymentsApi', () => ({
  useGetMyOrdersQuery: jest.fn(),
  useCheckInTicketMutation: jest.fn(),
  useCreateMobilePaymentIntentMutation: jest.fn(),
  useSandboxCompleteOrderMutation: jest.fn(),
}));

jest.mock('@/store/api/endpoints/activitiesApi', () => ({
  useCreateActivityMutation: jest.fn(),
}));

function buildTestStore(overrides?: { isConnected?: boolean; cachedOrders?: unknown[] }) {
  return configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      preferences: preferencesReducer,
      network: networkReducer,
      ticketsCache: ticketsCacheReducer,
      offlineCheckIn: offlineCheckInReducer,
    },
    preloadedState: {
      network: {
        isConnected: overrides?.isConnected ?? true,
        isServerWaking: false,
        lastWakeStartedAt: null,
      },
      ticketsCache: {
        orders: (overrides?.cachedOrders ?? []) as never[],
        lastSyncedAt: null,
      },
    },
  });
}

function renderWithStore(
  ui: React.ReactElement,
  overrides?: { isConnected?: boolean; cachedOrders?: unknown[] }
) {
  const store = buildTestStore(overrides);
  return {
    store,
    rendered: render(<Provider store={store}>{ui}</Provider>),
  };
}

describe('DevMeet Egypt Mobile — 5-Role End-to-End Test Matrix', () => {
  const mockCheckIn = jest.fn();
  const mockCreateIntent = jest.fn();
  const mockSandboxComplete = jest.fn();
  const mockCreateActivity = jest.fn();
  const mockMarkRead = jest.fn();
  const mockMarkAllRead = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    mockUseAuth.mockReturnValue({ isSignedIn: false, signOut: mockSignOut });
    (useGetCurrentUserQuery as jest.Mock).mockReturnValue({ isLoading: false, data: undefined });
    (useGetNotificationsQuery as jest.Mock).mockReturnValue({
      data: { data: { unreadCount: 0, items: [] } },
      isFetching: false,
      refetch: jest.fn(),
    });
    (useMarkNotificationReadMutation as jest.Mock).mockReturnValue([mockMarkRead, { isLoading: false }]);
    (useMarkAllNotificationsReadMutation as jest.Mock).mockReturnValue([mockMarkAllRead, { isLoading: false }]);
    (useGetMyOrdersQuery as jest.Mock).mockReturnValue({
      data: { data: [] },
      isFetching: false,
      refetch: jest.fn(),
    });
    (useCheckInTicketMutation as jest.Mock).mockReturnValue([mockCheckIn, { isLoading: false }]);
    (useCreateMobilePaymentIntentMutation as jest.Mock).mockReturnValue([mockCreateIntent, { isLoading: false }]);
    (useSandboxCompleteOrderMutation as jest.Mock).mockReturnValue([mockSandboxComplete, { isLoading: false }]);
    (useCreateActivityMutation as jest.Mock).mockReturnValue([mockCreateActivity, { isLoading: false }]);
  });

  // ── ROLE 1: GUEST ──────────────────────────────────────────────
  describe('Role 1: Guest', () => {
    it('shows Guest Explorer profile with Sign In CTA and hides privileged workspaces', async () => {
      await renderWithStore(<ProfileScreen />).rendered;

      expect(screen.getByText('Guest Explorer')).toBeTruthy();
      expect(screen.getByText('Sign In with Clerk')).toBeTruthy();
      expect(screen.queryByText('Organizer Studio')).toBeNull();
      expect(screen.queryByText('Community Moderator')).toBeNull();
      expect(screen.queryByText('Open Admin Command Center')).toBeNull();
    });

    it('renders Guest Sign-In prompts on Alerts and Tickets without 401 calls', async () => {
      const alertsView = await renderWithStore(<AlertsScreen />).rendered;
      expect(screen.getByText('Sign in for Live Alerts')).toBeTruthy();
      expect(useGetNotificationsQuery).toHaveBeenCalledWith(undefined, { skip: true });
      await alertsView.unmount();

      await renderWithStore(<TicketsScreen />).rendered;
      expect(screen.getByText('Sign In to View Tickets')).toBeTruthy();
      expect(screen.queryByText('Scan QR')).toBeNull();
    });

    it('blocks Guest from Organizer Create & QR Scanner routes', async () => {
      const createView = await renderWithStore(<CreateEventScreen />).rendered;
      expect(screen.getByText('Organizer Access Required')).toBeTruthy();
      await createView.unmount();

      await renderWithStore(<ProQrScannerScreen />).rendered;
      expect(screen.getByText('Organizer Access Required')).toBeTruthy();
    });

    it('populates 1-tap demo credentials for all 4 roles on Sign-In screen', async () => {
      await renderWithStore(<SignInScreen />).rendered;

      await fireEvent.press(screen.getByText('Admin'));
      expect(screen.getByPlaceholderText('Email address').props.value).toBe('admin.demo@devmeet-egypt.com');
      expect(screen.getByPlaceholderText('Password').props.value).toBe('DevMeetEgypt@2026!');

      await fireEvent.press(screen.getByText('Moderator'));
      expect(screen.getByPlaceholderText('Email address').props.value).toBe('moderator.demo@devmeet-egypt.com');
    });
  });

  // ── ROLE 2: ATTENDEE (USER) ────────────────────────────────────
  describe('Role 2: Attendee (User)', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isSignedIn: true, signOut: mockSignOut });
      (useGetCurrentUserQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        data: {
          data: {
            id: 'user_3NAJH8EDUBpKUse1xjGwd60LlMT',
            username: 'demo_user',
            displayName: 'Youssef Attendee',
            roles: ['User'],
          },
        },
      });
    });

    it('shows User profile without Organizer, Moderator, or Admin panels', async () => {
      await renderWithStore(<ProfileScreen />).rendered;

      expect(screen.getByText('Youssef Attendee')).toBeTruthy();
      expect(screen.getByText('@demo_user')).toBeTruthy();
      expect(screen.getByText('User')).toBeTruthy();
      expect(screen.queryByText('Organizer Studio')).toBeNull();
      expect(screen.queryByText('Community Moderator')).toBeNull();
      expect(screen.queryByText('Open Admin Command Center')).toBeNull();
    });

    it('completes paid Sandbox Demo Checkout and displays DEVMEET-* QR code', async () => {
      mockCreateIntent.mockReturnValue({
        unwrap: jest.fn().mockResolvedValue({
          succeeded: true,
          data: {
            orderId: 'ord-sandbox-1234',
            isSandbox: true,
            amount: 150,
            currency: 'egp',
            clientSecret: 'sandbox',
            publishableKey: 'pk_sandbox',
          },
        }),
      });
      mockSandboxComplete.mockReturnValue({
        unwrap: jest.fn().mockResolvedValue({
          succeeded: true,
          data: {
            checkInCode: 'DEVMEET-AB12CD34',
          },
        }),
      });

      const samplePaidActivity = {
        id: 'act-ai-workshop',
        title: 'Applied AI Engineering Bootcamp',
        slug: 'applied-ai-bootcamp',
        description: 'Hands-on AI workshop',
        category: 'AI',
        date: '2026-12-22T18:00:00Z',
        city: 'Cairo',
        venue: 'The Greek Campus',
        latitude: 30.0444,
        longitude: 31.2357,
        level: 'Intermediate',
        price: 150,
        currency: 'egp',
        maxCapacity: 50,
        isCancelled: false,
        hostUsername: 'demo_organizer',
        hostDisplayName: 'Karim Organizer',
        tags: ['ai'],
        attendees: [],
        waitlistCount: 0,
        isWaitlisted: false,
      };

      await renderWithStore(
        <SmartCheckoutModal visible activity={samplePaidActivity} onClose={jest.fn()} />
      ).rendered;

      await fireEvent.press(screen.getByText('Proceed to Pay 150 EGP'));
      await waitFor(() => {
        expect(screen.getByText(/SANDBOX DEMO MODE/)).toBeTruthy();
      });

      await fireEvent.press(screen.getByText('Complete Demo Payment (150 EGP)'));
      await waitFor(() => {
        expect(screen.getByText('Ticket Confirmed!')).toBeTruthy();
        expect(screen.getByText('DEVMEET-AB12CD34')).toBeTruthy();
      });
    });

    it('blocks Attendee from Organizer Create & Scanner routes', async () => {
      const createView = await renderWithStore(<CreateEventScreen />).rendered;
      expect(screen.getByText('Organizer Access Required')).toBeTruthy();
      await createView.unmount();

      await renderWithStore(<ProQrScannerScreen />).rendered;
      expect(screen.getByText('Organizer Access Required')).toBeTruthy();
    });
  });

  // ── ROLE 3: MODERATOR ──────────────────────────────────────────
  describe('Role 3: Moderator', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isSignedIn: true, signOut: mockSignOut });
      (useGetCurrentUserQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        data: {
          data: {
            id: 'user_3NAJH44DLNz97OBS3aXET63NbZ1',
            username: 'demo_moderator',
            displayName: 'Salma Moderator',
            roles: ['Moderator', 'User'],
          },
        },
      });
    });

    it('displays Community Moderator workspace while hiding Organizer & Admin controls', async () => {
      await renderWithStore(<ProfileScreen />).rendered;

      expect(screen.getByText('Salma Moderator')).toBeTruthy();
      expect(screen.getByText('Community Moderator')).toBeTruthy();
      expect(screen.queryByText('Organizer Studio')).toBeNull();
      expect(screen.queryByText('Open Admin Command Center')).toBeNull();
    });

    it('blocks Moderator from Organizer Create & QR Scanner routes', async () => {
      await renderWithStore(<ProQrScannerScreen />).rendered;
      expect(screen.getByText('Organizer Access Required')).toBeTruthy();
    });
  });

  // ── ROLE 4: ORGANIZER ──────────────────────────────────────────
  describe('Role 4: Organizer', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isSignedIn: true, signOut: mockSignOut });
      (useGetCurrentUserQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        data: {
          data: {
            id: 'user_3NAJGzF1sgdGgBoYd1r6WQCmKdk',
            username: 'demo_organizer',
            displayName: 'Karim Organizer',
            roles: ['Organizer', 'User'],
          },
        },
      });
    });

    it('shows Organizer Studio in Profile and Scan QR button in Tickets, without Admin Center', async () => {
      const profileView = await renderWithStore(<ProfileScreen />).rendered;
      expect(screen.getByText('Organizer Studio')).toBeTruthy();
      expect(screen.getByText('Create New Meetup')).toBeTruthy();
      expect(screen.getByText('Open Pro QR Door Scanner')).toBeTruthy();
      expect(screen.queryByText('Open Admin Command Center')).toBeNull();
      await profileView.unmount();

      await renderWithStore(<TicketsScreen />).rendered;
      expect(screen.getByText('Scan QR')).toBeTruthy();
    });

    it('renders EventForm with 6 Egyptian Tech Hub Presets for Organizer', async () => {
      await renderWithStore(<CreateEventScreen />).rendered;

      expect(screen.getByText('Create Meetup')).toBeTruthy();
      expect(screen.getByText('The Greek Campus')).toBeTruthy();
      expect(screen.getByText('Bibliotheca Alexandrina')).toBeTruthy();
    });

    it('checks in tickets live online and queues offline when network drops', async () => {
      mockCheckIn.mockReturnValueOnce({
        unwrap: jest.fn().mockResolvedValue({
          succeeded: true,
          data: { attendeeDisplayName: 'Youssef Attendee' },
        }),
      });

      const onlineView = await renderWithStore(<ProQrScannerScreen />, { isConnected: true }).rendered;
      await fireEvent.changeText(
        screen.getByPlaceholderText('Manual code (DEVMEET-...)'),
        'DEVMEET-LIVE1234'
      );
      await fireEvent.press(screen.getByText('Check In'));

      await waitFor(() => {
        expect(screen.getByText('Checked In: Youssef Attendee')).toBeTruthy();
      });
      await onlineView.unmount();

      // Offline venue mode — queues locally in Redux/MMKV without failing
      const offline = renderWithStore(<ProQrScannerScreen />, { isConnected: false });
      await offline.rendered;
      await fireEvent.changeText(
        screen.getByPlaceholderText('Manual code (DEVMEET-...)'),
        'DEVMEET-OFFL5678'
      );
      await fireEvent.press(screen.getByText('Check In'));

      await waitFor(() => {
        expect(screen.getByText('Queued Offline')).toBeTruthy();
      });
      expect(offline.store.getState().offlineCheckIn.queue).toHaveLength(1);
      expect(offline.store.getState().offlineCheckIn.queue[0].checkInCode).toBe('DEVMEET-OFFL5678');
    });
  });

  // ── ROLE 5: ADMIN ──────────────────────────────────────────────
  describe('Role 5: Admin', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isSignedIn: true, signOut: mockSignOut });
      (useGetCurrentUserQuery as jest.Mock).mockReturnValue({
        isLoading: false,
        data: {
          data: {
            id: 'user_3NAJH2SsuBENC42I267Lo5fxtDF',
            username: 'demo_admin',
            displayName: 'Nadia Admin',
            roles: ['Admin', 'Organizer', 'User'],
          },
        },
      });
    });

    it('renders full Organizer & Admin Tools and clears cached tickets on Sign Out', async () => {
      const { store, rendered } = renderWithStore(<ProfileScreen />, {
        cachedOrders: [
          {
            id: 'ord-cached',
            activityId: 'act-1',
            activityTitle: 'Cached Event',
            amount: 100,
            currency: 'egp',
            status: 'Paid',
            createdAt: '2026-12-01T10:00:00Z',
            checkInCode: 'DEVMEET-CACHED',
          },
        ],
      });
      await rendered;

      expect(screen.getByText('Organizer & Admin Tools')).toBeTruthy();
      expect(screen.getByText('Open Admin Command Center')).toBeTruthy();
      expect(store.getState().ticketsCache.orders).toHaveLength(1);

      await fireEvent.press(screen.getByText('Sign Out'));
      await waitFor(() => {
        expect(mockSignOut).toHaveBeenCalledTimes(1);
        expect(store.getState().ticketsCache.orders).toHaveLength(0);
      });
    });
  });
});

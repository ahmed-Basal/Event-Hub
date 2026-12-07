import React from 'react';
import { Alert } from 'react-native';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AdminCommandCenterScreen from '../app/admin/index';
import { requireBiometricConfirmation } from '@/services/security/biometricGuard';
import {
  useDeleteActivityAsAdminMutation,
  useGetAdminDashboardQuery,
  useGetAuditLogsQuery,
  useGetUsersWithRolesQuery,
  useToggleCancelActivityMutation,
  useUpdateUserRolesMutation,
} from '@/store/api/endpoints/adminApi';
import { useGetCurrentUserQuery } from '@/store/api/endpoints/identityApi';
import { useRefundOrderMutation } from '@/store/api/endpoints/paymentsApi';
import preferencesReducer from '@/store/slices/preferencesSlice';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

const mockUseAuth = jest.fn(() => ({ isSignedIn: true, signOut: jest.fn() }));
jest.mock('@clerk/clerk-expo', () => ({
  useAuth: () => mockUseAuth(),
}));

jest.mock('@/services/security/biometricGuard', () => ({
  requireBiometricConfirmation: jest.fn(),
}));

jest.mock('@/store/api/endpoints/identityApi', () => ({
  useGetCurrentUserQuery: jest.fn(),
}));

jest.mock('@/store/api/endpoints/adminApi', () => ({
  useGetAdminDashboardQuery: jest.fn(),
  useGetUsersWithRolesQuery: jest.fn(),
  useGetAuditLogsQuery: jest.fn(),
  useUpdateUserRolesMutation: jest.fn(),
  useToggleCancelActivityMutation: jest.fn(),
  useDeleteActivityAsAdminMutation: jest.fn(),
}));

jest.mock('@/store/api/endpoints/paymentsApi', () => ({
  useRefundOrderMutation: jest.fn(),
}));

function renderWithStore(ui: React.ReactElement) {
  const store = configureStore({
    reducer: {
      preferences: preferencesReducer,
    },
  });
  return render(<Provider store={store}>{ui}</Provider>);
}

const mockDashboard = {
  kpis: {
    totalRevenue: 4500,
    paidOrdersCount: 18,
    totalUsers: 42,
    activeEventsCount: 9,
    cancelledEventsCount: 1,
  },
  orders: [
    {
      id: 'ord-100',
      activityId: 'act-1',
      activityTitle: 'Cairo .NET 11 Summit',
      buyerDisplayName: 'Bob Dev',
      buyerEmail: 'bob@test.com',
      amount: 250,
      currency: 'egp',
      status: 'Paid',
      createdAt: '2026-12-01T10:00:00Z',
      paidAt: '2026-12-01T10:05:00Z',
    },
  ],
  activities: [
    {
      id: 'act-1',
      title: 'Cairo .NET 11 Summit',
      category: '.NET',
      city: 'Cairo',
      date: '2026-12-20T18:00:00Z',
      price: 250,
      maxCapacity: 100,
      isCancelled: false,
      attendeesCount: 40,
      hostDisplayName: 'Sara Host',
    },
  ],
  trackAnalytics: [
    { track: '.NET', eventsCount: 4, attendeesCount: 120, revenue: 3000 },
  ],
};

describe('AdminCommandCenterScreen', () => {
  const mockRefundTrigger = jest.fn();
  const mockUpdateRolesTrigger = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ isSignedIn: true, signOut: jest.fn() });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    mockRefundTrigger.mockReturnValue({ unwrap: jest.fn().mockResolvedValue({ succeeded: true }) });
    mockUpdateRolesTrigger.mockReturnValue({ unwrap: jest.fn().mockResolvedValue({ succeeded: true }) });

    (useGetCurrentUserQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: {
        data: {
          id: 'admin-1',
          username: 'admin',
          displayName: 'Platform Admin',
          roles: ['Admin'],
        },
      },
    });

    (useGetAdminDashboardQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      isFetching: false,
      refetch: jest.fn(),
      data: { data: mockDashboard },
    });

    (useGetUsersWithRolesQuery as jest.Mock).mockReturnValue({
      isFetching: false,
      refetch: jest.fn(),
      data: {
        data: [
          {
            id: 'admin-1',
            username: 'admin',
            displayName: 'Platform Admin',
            email: 'admin@test.com',
            roles: ['Admin'],
          },
          {
            id: 'user-2',
            username: 'bob',
            displayName: 'Bob Dev',
            email: 'bob@test.com',
            roles: ['User'],
          },
        ],
      },
    });

    (useGetAuditLogsQuery as jest.Mock).mockReturnValue({
      isFetching: false,
      refetch: jest.fn(),
      data: {
        data: [
          {
            id: 'log-1',
            actorUserId: 'admin-1',
            actorUsername: 'admin',
            action: 'OrderRefunded',
            entityType: 'TicketOrder',
            entityId: 'ord-999',
            detailsJson: '{"amount":250}',
            timestampUtc: '2026-12-06T12:00:00Z',
          },
        ],
      },
    });

    (useRefundOrderMutation as jest.Mock).mockReturnValue([mockRefundTrigger, { isLoading: false }]);
    (useUpdateUserRolesMutation as jest.Mock).mockReturnValue([mockUpdateRolesTrigger, { isLoading: false }]);
    (useToggleCancelActivityMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
    (useDeleteActivityAsAdminMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }]);
  });

  it.each([
    ['User', true, ['User']],
    ['Moderator', true, ['Moderator', 'User']],
    ['Organizer', true, ['Organizer', 'User']],
    ['Guest', false, []],
  ])('blocks %s with Admin Access Required screen', async (_label, isSignedIn, testRoles) => {
    mockUseAuth.mockReturnValue({ isSignedIn, signOut: jest.fn() });
    (useGetCurrentUserQuery as jest.Mock).mockReturnValue({
      isLoading: false,
      data: isSignedIn
        ? { data: { id: 'u1', username: 'bob', displayName: 'Bob', roles: testRoles } }
        : undefined,
    });

    await renderWithStore(<AdminCommandCenterScreen />);
    expect(screen.getByText('Admin Access Required')).toBeTruthy();
  });

  it('renders KPIs and Track Analytics for Admin', async () => {
    await renderWithStore(<AdminCommandCenterScreen />);

    expect(screen.getByTestId('kpi-revenue').props.children).toBe('4500');
    expect(screen.getByTestId('kpi-orders').props.children).toBe(18);
    expect(screen.getByTestId('kpi-users').props.children).toBe(42);
    expect(screen.getByText('.NET')).toBeTruthy();
  });

  it('blocks refund when biometric confirmation fails', async () => {
    (requireBiometricConfirmation as jest.Mock).mockResolvedValueOnce({
      authenticated: false,
      reason: 'Authentication cancelled.',
    });

    await renderWithStore(<AdminCommandCenterScreen />);
    await fireEvent.press(screen.getByTestId('admin-tab-orders'));
    await fireEvent.press(screen.getByTestId('refund-btn-ord-100'));

    await waitFor(() => {
      expect(requireBiometricConfirmation).toHaveBeenCalledTimes(1);
    });
    expect(mockRefundTrigger).not.toHaveBeenCalled();
    expect(screen.getByTestId('admin-status-banner')).toBeTruthy();
  });

  it('executes refund only after biometric confirmation succeeds', async () => {
    (requireBiometricConfirmation as jest.Mock).mockResolvedValueOnce({ authenticated: true });

    await renderWithStore(<AdminCommandCenterScreen />);
    await fireEvent.press(screen.getByTestId('admin-tab-orders'));
    await fireEvent.press(screen.getByTestId('refund-btn-ord-100'));

    await waitFor(() => {
      expect(mockRefundTrigger).toHaveBeenCalledWith('ord-100');
    });
  });

  it('protects against Admin self-lockout and renders Audit logs', async () => {
    await renderWithStore(<AdminCommandCenterScreen />);
    await fireEvent.press(screen.getByTestId('admin-tab-users'));
    await fireEvent.press(screen.getByTestId('role-chip-admin-Admin'));

    expect(Alert.alert).toHaveBeenCalledWith(
      'Self-Lockout Protected',
      'You cannot remove your own Admin role.'
    );

    await fireEvent.press(screen.getByTestId('admin-tab-audit'));
    expect(screen.getByText('OrderRefunded')).toBeTruthy();
    expect(screen.getByText(/by @admin/)).toBeTruthy();
  });
});

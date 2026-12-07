import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Haptics from 'expo-haptics';
import {
  Activity,
  ArrowLeft,
  Ban,
  CheckCircle2,
  DollarSign,
  FileText,
  Lock,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react-native';
import { format } from 'date-fns';
import { NeonButton } from '@/components/common/NeonButton';
import { NeonSkeleton } from '@/components/common/NeonSkeleton';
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
import type { AdminUserDto } from '@/store/api/types';
import { colors } from '@/theme/tokens';

type AdminTab = 'overview' | 'orders' | 'users' | 'events' | 'audit';

const ALL_ROLES = ['User', 'Organizer', 'Moderator', 'Admin'] as const;

export default function AdminCommandCenterScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string[]>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const { isSignedIn } = useAuth();
  const { data: meResp, isLoading: isMeLoading } = useGetCurrentUserQuery(undefined, {
    skip: !isSignedIn,
  });
  const isAdmin = Boolean(isSignedIn && meResp?.data?.roles?.includes('Admin'));
  const currentUsername = meResp?.data?.username?.toLowerCase() ?? '';

  const {
    data: dashResp,
    isLoading: isDashLoading,
    isFetching: isDashFetching,
    refetch: refetchDashboard,
  } = useGetAdminDashboardQuery(undefined, { skip: !isAdmin });

  const {
    data: usersResp,
    isFetching: isUsersFetching,
    refetch: refetchUsers,
  } = useGetUsersWithRolesQuery(undefined, { skip: !isAdmin });

  const {
    data: auditResp,
    isFetching: isAuditFetching,
    refetch: refetchAudit,
  } = useGetAuditLogsQuery({ pageNumber: 1, pageSize: 50 }, { skip: !isAdmin });

  const [refundOrder, { isLoading: isRefunding }] = useRefundOrderMutation();
  const [updateUserRoles, { isLoading: isUpdatingRoles }] = useUpdateUserRolesMutation();
  const [toggleCancelActivity] = useToggleCancelActivityMutation();
  const [deleteActivityAsAdmin] = useDeleteActivityAsAdminMutation();

  if (isMeLoading) {
    return (
      <View className="flex-1 bg-bg px-4 pt-6">
        <NeonSkeleton className="mb-4 h-12 w-2/3 rounded-xl" />
        <NeonSkeleton className="h-44 w-full rounded-2xl" />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View className="flex-1 items-center justify-center bg-bg px-6">
        <ShieldAlert size={40} color={colors.danger} />
        <Text className="mt-3 text-xl font-bold text-white">Admin Access Required</Text>
        <Text className="mb-6 mt-1 text-center text-sm text-muted">
          This command center requires the Admin role on your DevMeet Egypt account.
        </Text>
        <NeonButton title="Go Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const dashboard = dashResp?.data;
  const users = usersResp?.data ?? [];
  const auditLogs = auditResp?.data ?? [];

  const handleBiometricRefund = async (
    orderId: string,
    title: string,
    amount: number,
    currency: string
  ) => {
    setStatusMessage(null);
    const guard = await requireBiometricConfirmation(
      `Confirm refund of ${amount} ${currency.toUpperCase()} for ${title}`
    );
    if (!guard.authenticated) {
      setStatusMessage(guard.reason ?? 'Biometric verification cancelled.');
      Alert.alert('Refund Blocked', guard.reason ?? 'Biometric authentication is required.');
      return;
    }

    try {
      await refundOrder(orderId).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStatusMessage(`Refund issued for order ${orderId.slice(0, 8)}.`);
      void refetchDashboard();
      void refetchAudit();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ??
        'Refund failed. Checked-in tickets cannot be refunded.';
      setStatusMessage(msg);
      Alert.alert('Refund Error', msg);
    }
  };

  const getEffectiveRoles = (user: AdminUserDto): string[] =>
    roleDrafts[user.username] ?? user.roles;

  const toggleUserRoleDraft = (user: AdminUserDto, role: string) => {
    const current = getEffectiveRoles(user);
    const isSelf = user.username.toLowerCase() === currentUsername;

    if (isSelf && role === 'Admin' && current.includes('Admin')) {
      Alert.alert('Self-Lockout Protected', 'You cannot remove your own Admin role.');
      return;
    }

    const next = current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];

    if (next.length === 0) {
      Alert.alert('Role Required', 'Each user must have at least one role.');
      return;
    }

    setRoleDrafts((prev) => ({ ...prev, [user.username]: next }));
  };

  const handleSaveRoles = async (user: AdminUserDto) => {
    const roles = getEffectiveRoles(user);
    const guard = await requireBiometricConfirmation(
      `Update RBAC roles for @${user.username} to [${roles.join(', ')}]`
    );
    if (!guard.authenticated) {
      setStatusMessage(guard.reason ?? 'Biometric verification cancelled.');
      Alert.alert('Update Blocked', guard.reason ?? 'Biometric confirmation is required.');
      return;
    }

    try {
      await updateUserRoles({ username: user.username, roles }).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRoleDrafts((prev) => {
        const copy = { ...prev };
        delete copy[user.username];
        return copy;
      });
      setStatusMessage(`Updated roles for @${user.username}.`);
      void refetchUsers();
      void refetchAudit();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ?? 'Failed to update user roles.';
      Alert.alert('RBAC Error', msg);
    }
  };

  const handleToggleCancel = async (activityId: string) => {
    try {
      await toggleCancelActivity(activityId).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void refetchDashboard();
      void refetchAudit();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ?? 'Could not toggle status.';
      Alert.alert('Moderation Error', msg);
    }
  };

  const handleBiometricDeleteEvent = async (activityId: string, title: string) => {
    const guard = await requireBiometricConfirmation(`Permanently delete event "${title}"`);
    if (!guard.authenticated) {
      Alert.alert('Delete Blocked', guard.reason ?? 'Biometric authentication required.');
      return;
    }

    try {
      await deleteActivityAsAdmin(activityId).unwrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void refetchDashboard();
      void refetchAudit();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ??
        'Cannot delete events with active paid/pending orders. Refund first.';
      Alert.alert('Delete Rejected', msg);
    }
  };

  const handleRefreshAll = () => {
    void refetchDashboard();
    void refetchUsers();
    void refetchAudit();
  };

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
            <Text className="text-lg font-bold text-white">Admin Command Center</Text>
            <View className="flex-row items-center gap-1">
              <Lock size={11} color={colors.accent} />
              <Text className="text-[11px] text-accent">Biometric Guard Active</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="max-h-12 px-4 pb-2"
        contentContainerStyle={{ gap: 8 }}
      >
        {(
          [
            { key: 'overview', label: 'Overview' },
            { key: 'orders', label: `Orders (${dashboard?.orders.length ?? 0})` },
            { key: 'users', label: `Users (${users.length})` },
            { key: 'events', label: `Events (${dashboard?.activities.length ?? 0})` },
            { key: 'audit', label: `Audit (${auditLogs.length})` },
          ] as { key: AdminTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              testID={`admin-tab-${tab.key}`}
              onPress={() => setActiveTab(tab.key)}
              className={`rounded-full border px-4 py-2 ${
                active ? 'border-primary bg-primary/20' : 'border-white/10 bg-surface'
              }`}
            >
              <Text className={`text-xs font-bold ${active ? 'text-primary' : 'text-muted'}`}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {statusMessage ? (
        <View
          testID="admin-status-banner"
          className="mx-4 mb-2 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2"
        >
          <Text className="text-xs text-accent">{statusMessage}</Text>
        </View>
      ) : null}

      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 40, paddingTop: 6 }}
        refreshControl={
          <RefreshControl
            refreshing={isDashFetching || isUsersFetching || isAuditFetching}
            onRefresh={handleRefreshAll}
            tintColor={colors.primary}
          />
        }
      >
        {isDashLoading ? (
          <View className="gap-3">
            <NeonSkeleton className="h-28 w-full rounded-2xl" />
            <NeonSkeleton className="h-28 w-full rounded-2xl" />
          </View>
        ) : activeTab === 'overview' && dashboard ? (
          <View>
            <View className="mb-4 flex-row flex-wrap gap-3">
              <View className="min-w-[46%] flex-1 rounded-2xl border border-white/10 bg-surface p-4">
                <DollarSign size={18} color={colors.accent} />
                <Text className="mt-2 text-2xl font-bold text-white" testID="kpi-revenue">
                  {dashboard.kpis.totalRevenue.toFixed(0)}
                </Text>
                <Text className="text-xs text-muted">Total Revenue</Text>
              </View>
              <View className="min-w-[46%] flex-1 rounded-2xl border border-white/10 bg-surface p-4">
                <CheckCircle2 size={18} color={colors.primary} />
                <Text className="mt-2 text-2xl font-bold text-white" testID="kpi-orders">
                  {dashboard.kpis.paidOrdersCount}
                </Text>
                <Text className="text-xs text-muted">Paid Orders</Text>
              </View>
              <View className="min-w-[46%] flex-1 rounded-2xl border border-white/10 bg-surface p-4">
                <Users size={18} color={colors.primary} />
                <Text className="mt-2 text-2xl font-bold text-white" testID="kpi-users">
                  {dashboard.kpis.totalUsers}
                </Text>
                <Text className="text-xs text-muted">Registered Users</Text>
              </View>
              <View className="min-w-[46%] flex-1 rounded-2xl border border-white/10 bg-surface p-4">
                <Activity size={18} color={colors.success} />
                <Text className="mt-2 text-2xl font-bold text-white">
                  {dashboard.kpis.activeEventsCount} / {dashboard.kpis.cancelledEventsCount}
                </Text>
                <Text className="text-xs text-muted">Active / Cancelled</Text>
              </View>
            </View>

            <Text className="mb-2.5 text-sm font-bold text-white">Track Analytics</Text>
            {dashboard.trackAnalytics.map((track) => (
              <View
                key={track.track}
                className="mb-2.5 rounded-2xl border border-white/10 bg-surface p-4"
              >
                <View className="mb-1 flex-row items-center justify-between">
                  <Text className="text-sm font-bold text-primary">{track.track}</Text>
                  <Text className="text-sm font-bold text-accent">
                    {track.revenue.toFixed(0)} Rev
                  </Text>
                </View>
                <Text className="text-xs text-muted">
                  {track.eventsCount} events · {track.attendeesCount} attendees
                </Text>
              </View>
            ))}
          </View>
        ) : activeTab === 'orders' && dashboard ? (
          <View>
            {dashboard.orders.map((order) => (
              <View
                key={order.id}
                className="mb-3 rounded-2xl border border-white/10 bg-surface p-4"
              >
                <View className="mb-1.5 flex-row items-center justify-between">
                  <Text className="flex-1 text-sm font-bold text-white" numberOfLines={1}>
                    {order.activityTitle}
                  </Text>
                  <Text
                    className={`text-xs font-bold uppercase ${
                      order.status === 'Paid'
                        ? 'text-success'
                        : order.status === 'Refunded'
                          ? 'text-warning'
                          : 'text-muted'
                    }`}
                  >
                    {order.status}
                  </Text>
                </View>
                <Text className="mb-1 text-xs text-muted">
                  {order.buyerDisplayName} {order.buyerEmail ? `(${order.buyerEmail})` : ''}
                </Text>
                <View className="mt-2 flex-row items-center justify-between">
                  <Text className="text-sm font-bold text-primary">
                    {order.amount} {order.currency.toUpperCase()}
                  </Text>
                  {order.status === 'Paid' ? (
                    <Pressable
                      testID={`refund-btn-${order.id}`}
                      disabled={isRefunding}
                      onPress={() =>
                        void handleBiometricRefund(
                          order.id,
                          order.activityTitle,
                          order.amount,
                          order.currency
                        )
                      }
                      className="flex-row items-center gap-1.5 rounded-xl bg-danger/20 px-3.5 py-2"
                    >
                      <RotateCcw size={13} color={colors.danger} />
                      <Text className="text-xs font-bold text-danger">Biometric Refund</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : activeTab === 'users' ? (
          <View>
            {users.map((user) => {
              const effective = getEffectiveRoles(user);
              const dirty = Boolean(roleDrafts[user.username]);
              return (
                <View
                  key={user.id}
                  className="mb-3 rounded-2xl border border-white/10 bg-surface p-4"
                >
                  <Text className="text-sm font-bold text-white">{user.displayName}</Text>
                  <Text className="mb-3 text-xs text-muted">
                    @{user.username} · {user.email}
                  </Text>
                  <View className="mb-3 flex-row flex-wrap gap-2">
                    {ALL_ROLES.map((role) => {
                      const active = effective.includes(role);
                      return (
                        <Pressable
                          key={role}
                          testID={`role-chip-${user.username}-${role}`}
                          onPress={() => toggleUserRoleDraft(user, role)}
                          className={`rounded-full border px-3 py-1 ${
                            active
                              ? 'border-primary bg-primary/20'
                              : 'border-white/10 bg-elevated'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              active ? 'text-primary' : 'text-dim'
                            }`}
                          >
                            {role}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {dirty ? (
                    <NeonButton
                      title={`Save Roles for @${user.username}`}
                      loading={isUpdatingRoles}
                      onPress={() => void handleSaveRoles(user)}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : activeTab === 'events' && dashboard ? (
          <View>
            {dashboard.activities.map((act) => (
              <View
                key={act.id}
                className="mb-3 rounded-2xl border border-white/10 bg-surface p-4"
              >
                <View className="mb-1 flex-row items-center justify-between">
                  <Text className="flex-1 text-sm font-bold text-white" numberOfLines={1}>
                    {act.title}
                  </Text>
                  <Text
                    className={`text-[11px] font-bold uppercase ${
                      act.isCancelled ? 'text-danger' : 'text-success'
                    }`}
                  >
                    {act.isCancelled ? 'Cancelled' : 'Active'}
                  </Text>
                </View>
                <Text className="mb-3 text-xs text-muted">
                  Host: {act.hostDisplayName} · {act.city} · {act.attendeesCount} going
                </Text>
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => void handleToggleCancel(act.id)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-warning/40 bg-warning/10 py-2.5"
                  >
                    <Ban size={13} color={colors.warning} />
                    <Text className="text-xs font-bold text-warning">
                      {act.isCancelled ? 'Reactivate' : 'Cancel Event'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleBiometricDeleteEvent(act.id, act.title)}
                    className="flex-row items-center justify-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5"
                  >
                    <Trash2 size={13} color={colors.danger} />
                    <Text className="text-xs font-bold text-danger">Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View>
            {auditLogs.map((log) => (
              <View
                key={log.id}
                className="mb-2.5 rounded-2xl border border-white/10 bg-surface p-3.5"
              >
                <View className="mb-1 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <FileText size={13} color={colors.primary} />
                    <Text className="text-xs font-bold text-primary">{log.action}</Text>
                  </View>
                  <Text className="text-[10px] text-dim">
                    {format(new Date(log.timestampUtc), 'MMM d, HH:mm')}
                  </Text>
                </View>
                <Text className="text-xs text-white">
                  {log.entityType} · {log.entityId.slice(0, 12)} · by @{log.actorUsername ?? 'system'}
                </Text>
                {log.detailsJson ? (
                  <Text className="mt-1 font-mono text-[10px] text-muted" numberOfLines={2}>
                    {log.detailsJson}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

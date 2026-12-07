import { baseApi } from '../baseApi';
import type { AdminDashboardDto, AdminUserDto, ApiResponse, AuditLogDto } from '../types';

export const adminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAdminDashboard: builder.query<ApiResponse<AdminDashboardDto>, void>({
      query: () => '/admin/dashboard',
      providesTags: ['Admin'],
    }),
    getAuditLogs: builder.query<
      ApiResponse<AuditLogDto[]>,
      { pageNumber?: number; pageSize?: number; action?: string; entityType?: string } | void
    >({
      query: (params) => ({
        url: '/admin/audit-logs',
        params: params ?? undefined,
      }),
      providesTags: ['AuditLogs'],
    }),
    getUsersWithRoles: builder.query<ApiResponse<AdminUserDto[]>, void>({
      query: () => '/admin/users',
      providesTags: ['Admin'],
    }),
    updateUserRoles: builder.mutation<ApiResponse<string[]>, { username: string; roles: string[] }>({
      query: ({ username, roles }) => ({
        url: `/admin/users/${encodeURIComponent(username)}/roles`,
        method: 'POST',
        body: { roles },
      }),
      invalidatesTags: ['Admin', 'AuditLogs'],
    }),
    toggleCancelActivity: builder.mutation<ApiResponse<{ isCancelled: boolean }>, string>({
      query: (id) => ({
        url: `/admin/activities/${encodeURIComponent(id)}/toggle-cancel`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Activity', id },
        { type: 'Activities', id: 'LIST' },
        'Admin',
        'AuditLogs',
      ],
    }),
    deleteActivityAsAdmin: builder.mutation<ApiResponse<string>, string>({
      query: (id) => ({
        url: `/admin/activities/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Activity', id },
        { type: 'Activities', id: 'LIST' },
        'Admin',
        'AuditLogs',
      ],
    }),
  }),
});

export const {
  useGetAdminDashboardQuery,
  useGetAuditLogsQuery,
  useGetUsersWithRolesQuery,
  useUpdateUserRolesMutation,
  useToggleCancelActivityMutation,
  useDeleteActivityAsAdminMutation,
} = adminApi;

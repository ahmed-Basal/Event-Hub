import { baseApi } from '../baseApi';
import type { ApiResponse, NotificationsEnvelopeDto } from '../types';

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<ApiResponse<NotificationsEnvelopeDto>, void>({
      query: () => '/notifications',
      providesTags: ['Notifications'],
    }),
    markNotificationRead: builder.mutation<ApiResponse<unknown>, string>({
      query: (id) => ({
        url: `/notifications/${encodeURIComponent(id)}/read`,
        method: 'POST',
      }),
      invalidatesTags: ['Notifications'],
    }),
    markAllNotificationsRead: builder.mutation<ApiResponse<unknown>, void>({
      query: () => ({
        url: '/notifications/read-all',
        method: 'POST',
      }),
      invalidatesTags: ['Notifications'],
    }),
    registerPushToken: builder.mutation<
      ApiResponse<{ id: string; token: string; platform: string }>,
      { token: string; platform: 'ios' | 'android'; deviceName?: string }
    >({
      query: (body) => ({
        url: '/notifications/push-tokens',
        method: 'POST',
        body,
      }),
    }),
    unregisterPushToken: builder.mutation<ApiResponse<{ removed: boolean }>, { token: string }>({
      query: (body) => ({
        url: '/notifications/push-tokens',
        method: 'DELETE',
        body,
      }),
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useRegisterPushTokenMutation,
  useUnregisterPushTokenMutation,
} = notificationsApi;

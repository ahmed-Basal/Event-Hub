import { baseApi } from '../baseApi';
import type { ActivityDto, ApiResponse } from '../types';

export interface GetActivitiesParams {
  pageNumber?: number;
  pageSize?: number;
  filter?: string;
  startDate?: string;
  category?: string;
  city?: string;
  search?: string;
  pricing?: 'free' | 'paid' | 'all';
}

export interface CreateActivityBody {
  title: string;
  description: string;
  category: string;
  date: string;
  city: string;
  venue: string;
  latitude: number;
  longitude: number;
  level?: string;
  price?: number;
  currency?: string;
  maxCapacity?: number | null;
  tags?: string[];
  image?: string;
}

export const activitiesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getActivities: builder.query<ApiResponse<ActivityDto[]>, GetActivitiesParams | void>({
      query: (params) => ({
        url: '/activities',
        params: params ?? undefined,
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map((a) => ({ type: 'Activity' as const, id: a.id })),
              { type: 'Activities', id: 'LIST' },
            ]
          : [{ type: 'Activities', id: 'LIST' }],
    }),
    getActivity: builder.query<ApiResponse<ActivityDto>, string>({
      query: (id) => `/activities/${encodeURIComponent(id)}`,
      providesTags: (_result, _error, id) => [{ type: 'Activity', id }],
    }),
    toggleAttendance: builder.mutation<ApiResponse<unknown>, string>({
      query: (id) => ({
        url: `/activities/${encodeURIComponent(id)}/attend`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Activity', id },
        { type: 'Activities', id: 'LIST' },
        'Notifications',
      ],
    }),
    createActivity: builder.mutation<ApiResponse<string>, CreateActivityBody>({
      query: (body) => ({
        url: '/activities',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'Activities', id: 'LIST' }],
    }),
    editActivity: builder.mutation<ApiResponse<unknown>, { id: string; body: Partial<CreateActivityBody> }>({
      query: ({ id, body }) => ({
        url: `/activities/${encodeURIComponent(id)}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Activity', id },
        { type: 'Activities', id: 'LIST' },
      ],
    }),
    deleteActivity: builder.mutation<ApiResponse<unknown>, string>({
      query: (id) => ({
        url: `/activities/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      invalidatesTags: [{ type: 'Activities', id: 'LIST' }],
    }),
  }),
});

export const {
  useGetActivitiesQuery,
  useGetActivityQuery,
  useToggleAttendanceMutation,
  useCreateActivityMutation,
  useEditActivityMutation,
  useDeleteActivityMutation,
} = activitiesApi;

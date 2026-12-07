import { baseApi } from '../baseApi';
import type { ApiResponse, ProfileDto } from '../types';

export const profilesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getProfile: builder.query<ApiResponse<ProfileDto>, string>({
      query: (username) => `/profiles/${encodeURIComponent(username)}`,
      providesTags: (_result, _error, username) => [{ type: 'Profile', id: username }],
    }),
    toggleFollow: builder.mutation<ApiResponse<unknown>, string>({
      query: (username) => ({
        url: `/profiles/${encodeURIComponent(username)}/follow`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, username) => [{ type: 'Profile', id: username }],
    }),
    editProfile: builder.mutation<ApiResponse<unknown>, { displayName: string; bio?: string }>({
      query: (body) => ({
        url: '/profiles',
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Profile', 'Identity'],
    }),
  }),
});

export const { useGetProfileQuery, useToggleFollowMutation, useEditProfileMutation } = profilesApi;

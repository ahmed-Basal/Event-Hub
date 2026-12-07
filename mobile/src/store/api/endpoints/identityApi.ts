import { baseApi } from '../baseApi';
import type { ApiResponse, CurrentUserDto } from '../types';

export const identityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCurrentUser: builder.query<ApiResponse<CurrentUserDto>, void>({
      query: () => '/account',
      providesTags: ['Identity'],
    }),
  }),
});

export const { useGetCurrentUserQuery } = identityApi;

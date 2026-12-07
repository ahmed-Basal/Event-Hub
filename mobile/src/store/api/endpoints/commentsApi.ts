import { baseApi } from '../baseApi';
import type { ApiResponse, CommentDto, CommentTicketResponse } from '../types';

export const commentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getActivityComments: builder.query<ApiResponse<CommentDto[]>, string>({
      query: (activityId) => `/comments/${encodeURIComponent(activityId)}`,
    }),
    postActivityComment: builder.mutation<
      ApiResponse<CommentDto>,
      { activityId: string; body: string }
    >({
      query: ({ activityId, body }) => ({
        url: `/comments/${encodeURIComponent(activityId)}`,
        method: 'POST',
        body: { body },
      }),
    }),
    createCommentTicket: builder.mutation<ApiResponse<CommentTicketResponse>, void>({
      query: () => ({
        url: '/comments/ticket',
        method: 'POST',
      }),
    }),
  }),
});

export const {
  useGetActivityCommentsQuery,
  usePostActivityCommentMutation,
  useCreateCommentTicketMutation,
} = commentsApi;

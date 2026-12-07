import { baseApi } from '../baseApi';
import { setCachedOrders } from '../../slices/ticketsCacheSlice';
import type {
  ApiResponse,
  CheckInTicketResult,
  MobilePaymentIntentResult,
  TicketOrderDto,
} from '../types';

export const paymentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyOrders: builder.query<ApiResponse<TicketOrderDto[]>, void>({
      query: () => '/payments/my-orders',
      providesTags: ['Tickets'],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.succeeded && Array.isArray(data.data)) {
            dispatch(setCachedOrders(data.data));
          }
        } catch {
          // Offline cache remains intact on error
        }
      },
    }),
    createMobilePaymentIntent: builder.mutation<
      ApiResponse<MobilePaymentIntentResult>,
      { activityId: string; idempotencyKey: string }
    >({
      query: ({ activityId, idempotencyKey }) => ({
        url: `/payments/payment-intent/${encodeURIComponent(activityId)}`,
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      }),
    }),
    sandboxCompleteOrder: builder.mutation<ApiResponse<TicketOrderDto>, string>({
      query: (orderId) => ({
        url: `/payments/sandbox-complete/${encodeURIComponent(orderId)}`,
        method: 'POST',
      }),
      invalidatesTags: ['Tickets', 'Activities', 'Notifications'],
    }),
    checkInTicket: builder.mutation<ApiResponse<CheckInTicketResult>, { checkInCode: string }>({
      query: (body) => ({
        url: '/payments/check-in',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Tickets', 'AuditLogs'],
    }),
    refundOrder: builder.mutation<ApiResponse<unknown>, string>({
      query: (orderId) => ({
        url: `/admin/orders/${encodeURIComponent(orderId)}/refund`,
        method: 'POST',
      }),
      invalidatesTags: ['Tickets', 'Admin', 'AuditLogs'],
    }),
  }),
});

export const {
  useGetMyOrdersQuery,
  useCreateMobilePaymentIntentMutation,
  useSandboxCompleteOrderMutation,
  useCheckInTicketMutation,
  useRefundOrderMutation,
} = paymentsApi;

import { agent } from '@/core/api/client';
import type { ApiResponse } from '@/core/api/types';
import type { CheckInTicketResult, CheckoutSessionResult, MyOrderDto } from '../types';

export interface OrderStatusResult {
  orderId: string;
  activityId: string;
  activityTitle: string;
  amount: number;
  currency: string;
  status: string;
  isPaid: boolean;
  paidAt?: string | null;
}

export const paymentsApi = {
  checkout: async (activityId: string, idempotencyKey?: string) => {
    const key = idempotencyKey || crypto.randomUUID();
    const res = await agent.post<{ succeeded: boolean; data: CheckoutSessionResult }>(
      `/payments/checkout/${encodeURIComponent(activityId)}`,
      null,
      {
        headers: {
          'Idempotency-Key': key,
        },
      }
    );
    return res.data.data;
  },
  sandboxComplete: async (orderId: string) => {
    const res = await agent.post(`/payments/sandbox-complete/${encodeURIComponent(orderId)}`);
    return res.data;
  },
  getOrderStatus: async (orderId: string) => {
    const res = await agent.get<{ succeeded: boolean; data: OrderStatusResult }>(
      `/payments/orders/${encodeURIComponent(orderId)}/status`
    );
    return res.data.data;
  },
  getMyOrders: async () => {
    const res = await agent.get<ApiResponse<MyOrderDto[]>>('/payments/my-orders');
    return res.data.data;
  },
  checkIn: async (checkInCode: string) => {
    const res = await agent.post<ApiResponse<CheckInTicketResult>>('/payments/check-in', {
      checkInCode,
    });
    return res.data.data;
  },
};

export interface CheckoutSessionResult {
  orderId: string;
  sessionId: string;
  checkoutUrl: string;
  isSandbox: boolean;
}

export interface MyOrderDto {
  id: string;
  activityId: string;
  activityTitle: string;
  amount: number;
  currency: string;
  status: string;
  checkInCode?: string | null;
  checkedInAtUtc?: string | null;
  createdAt: string;
  paidAt?: string | null;
}

export interface CheckInTicketResult {
  orderId: string;
  activityId: string;
  attendeeUserId: string;
  attendeeDisplayName: string;
  checkInCode: string;
  checkedInAtUtc: string;
}

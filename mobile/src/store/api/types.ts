export interface PaginationMeta {
  currentPage: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
}

export interface ApiResponse<T> {
  statusCode: number;
  succeeded: boolean;
  message?: string;
  errors?: string[];
  data: T;
  meta?: PaginationMeta;
}

export interface ActivityAttendeeDto {
  username: string;
  displayName: string;
  bio?: string | null;
  image?: string | null;
  isHost: boolean;
  following: boolean;
  followersCount: number;
  followingCount: number;
}

export interface ActivityDto {
  id: string;
  title: string;
  slug: string;
  date: string;
  description: string;
  category: string;
  isCancelled: boolean;
  city: string;
  venue: string;
  latitude: number;
  longitude: number;
  image?: string | null;
  level: string;
  price: number;
  currency: string;
  hotScore?: number;
  maxCapacity?: number | null;
  waitlistCount: number;
  isWaitlisted?: boolean;
  tags: string[];
  hostUsername?: string | null;
  hostDisplayName?: string | null;
  attendees: ActivityAttendeeDto[];
}

export interface TicketOrderDto {
  id: string;
  activityId: string;
  activityTitle: string;
  amount: number;
  currency: string;
  status: 'Pending' | 'Paid' | 'Failed' | 'Refunded' | string;
  checkInCode?: string | null;
  checkedInAtUtc?: string | null;
  createdAt: string;
  paidAt?: string | null;
}

export interface MobilePaymentIntentResult {
  orderId: string;
  paymentIntentId: string;
  clientSecret: string;
  publishableKey: string;
  customerId?: string | null;
  ephemeralKeySecret?: string | null;
  amount: number;
  currency: string;
  isSandbox: boolean;
}

export interface CheckInTicketResult {
  orderId: string;
  activityId: string;
  attendeeUserId: string;
  attendeeDisplayName: string;
  checkInCode: string;
  checkedInAtUtc: string;
}

export interface NotificationDto {
  id: string;
  type: string;
  message: string;
  targetUrl?: string | null;
  isRead: boolean;
  createdAt: string;
  actorUsername?: string | null;
  actorDisplayName?: string | null;
  actorImage?: string | null;
}

export interface NotificationsEnvelopeDto {
  unreadCount: number;
  items: NotificationDto[];
}

export interface CurrentUserDto {
  id: string;
  username: string;
  displayName: string;
  image?: string | null;
  roles: string[];
}

export interface AdminUserDto {
  id: string;
  username: string;
  displayName: string;
  email: string;
  picture?: string | null;
  roles: string[];
}

export interface ProfileDto {
  id: string;
  userName: string;
  displayName: string;
  bio?: string | null;
  image?: string | null;
  following: boolean;
  followersCount: number;
  followingsCount: number;
}

export interface CommentDto {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  username: string;
  displayName: string;
  image?: string | null;
}

export interface CommentTicketResponse {
  ticket: string;
  expiresInSeconds: number;
}

export interface AdminKpisDto {
  totalRevenue: number;
  paidOrdersCount: number;
  totalUsers: number;
  activeEventsCount: number;
  cancelledEventsCount: number;
}

export interface AdminOrderDto {
  id: string;
  activityId: string;
  activityTitle: string;
  buyerDisplayName: string;
  buyerEmail?: string | null;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
  paidAt?: string | null;
}

export interface AdminActivitySummaryDto {
  id: string;
  title: string;
  category: string;
  city: string;
  date: string;
  price: number;
  maxCapacity?: number | null;
  isCancelled: boolean;
  attendeesCount: number;
  hostDisplayName: string;
}

export interface AdminTrackAnalyticsDto {
  track: string;
  eventsCount: number;
  attendeesCount: number;
  revenue: number;
}

export interface AdminDashboardDto {
  kpis: AdminKpisDto;
  orders: AdminOrderDto[];
  activities: AdminActivitySummaryDto[];
  trackAnalytics: AdminTrackAnalyticsDto[];
}

export interface AuditLogDto {
  id: string;
  actorUserId: string;
  actorUsername?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  detailsJson?: string | null;
  ipAddress?: string | null;
  traceId?: string | null;
  timestampUtc: string;
}

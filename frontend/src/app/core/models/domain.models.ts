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

export interface AuthUser {
  id: string;
  displayName: string;
  username: string;
  email?: string | null;
  image?: string | null;
  roles: string[];
}

export interface Attendee {
  username: string;
  displayName: string;
  bio?: string | null;
  image?: string | null;
  isHost: boolean;
  following: boolean;
  followersCount: number;
  followingCount: number;
}

export interface Activity {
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
  image: string;
  level?: string;
  price?: number;
  currency?: string;
  hotScore?: number;
  maxCapacity?: number | null;
  waitlistCount?: number;
  isWaitlisted?: boolean;
  tags: string[];
  hostUsername?: string | null;
  hostDisplayName?: string | null;
  attendees: Attendee[];
}

export interface ActivityQueryParams {
  pageNumber?: number;
  pageSize?: number;
  category?: string;
  filter?: string;
  startDate?: string;
  search?: string;
  city?: string;
  pricing?: string;
  sortBy?: string;
}

export interface CreateActivityPayload {
  title: string;
  description: string;
  category: string;
  date: string;
  city: string;
  venue: string;
  latitude: number;
  longitude: number;
  image?: string;
  level?: string;
  price?: number;
  currency?: string;
  maxCapacity?: number | null;
  tags?: string[];
}

export interface ChatComment {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  username: string;
  displayName: string;
  image?: string | null;
}

export interface CheckoutSessionResult {
  orderId: string;
  sessionId: string;
  checkoutUrl: string;
  isSandbox: boolean;
}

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

export interface Photo {
  id: string;
  url: string;
  isMain: boolean;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  bio?: string | null;
  image?: string | null;
  following: boolean;
  followersCount: number;
  followingCount: number;
  photos: Photo[];
}

export interface UserActivity {
  id: string;
  title: string;
  category: string;
  date: string;
  image?: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  message: string;
  targetUrl?: string | null;
  actorUsername?: string | null;
  actorDisplayName?: string | null;
  actorImage?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsEnvelope {
  unreadCount: number;
  items: NotificationItem[];
}

export interface AdminUserDto {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  roles: string[];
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

export interface AdminActivityDto {
  id: string;
  title: string;
  category: string;
  city: string;
  date: string;
  price: number;
  isCancelled: boolean;
  attendeesCount: number;
  hostDisplayName: string;
}

export interface TrackAnalyticDto {
  track: string;
  eventsCount: number;
  attendeesCount: number;
  revenue: number;
}

export interface AdminDashboardDto {
  kpis: {
    totalRevenue: number;
    paidOrdersCount: number;
    totalUsers: number;
    activeEventsCount: number;
    cancelledEventsCount: number;
  };
  orders: AdminOrderDto[];
  activities: AdminActivityDto[];
  trackAnalytics: TrackAnalyticDto[];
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

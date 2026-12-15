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

export const ACTIVITY_LEVELS = [
  { label: 'All Levels', value: 'All Levels' },
  { label: 'Beginner', value: 'Beginner' },
  { label: 'Intermediate', value: 'Intermediate' },
  { label: 'Advanced', value: 'Advanced' },
] as const;

export const ACTIVITY_CURRENCIES = [
  { label: 'EGP (ج.م)', value: 'egp' },
  { label: 'USD ($)', value: 'usd' },
] as const;

export function formatActivityPrice(price?: number | null, currency?: string | null): string {
  if (!price || price <= 0) return 'Free';
  const code = (currency || 'usd').toLowerCase();
  if (code === 'egp') return `${price} EGP`;
  if (code === 'usd') return `$${price}`;
  return `${price} ${code.toUpperCase()}`;
}

export function getAvailabilityInfo(activity: Pick<Activity, 'maxCapacity' | 'attendees' | 'waitlistCount'>) {
  if (!activity.maxCapacity || activity.maxCapacity <= 0) {
    return {
      label: 'Open Spots',
      spotsLeft: null as number | null,
      isFull: false,
    };
  }
  const spotsLeft = Math.max(0, activity.maxCapacity - activity.attendees.length);
  if (spotsLeft === 0) {
    return {
      label: activity.waitlistCount && activity.waitlistCount > 0
        ? `Sold Out • ${activity.waitlistCount} waitlisted`
        : 'Sold Out • Waitlist',
      spotsLeft: 0,
      isFull: true,
    };
  }
  return {
    label: `${spotsLeft} ${spotsLeft === 1 ? 'ticket' : 'tickets'} left`,
    spotsLeft,
    isFull: false,
  };
}

export const ACTIVITY_CATEGORIES = [
  { label: 'Backend', value: 'backend' },
  { label: 'Frontend', value: 'frontend' },
  { label: 'AI & Machine Learning', value: 'ai' },
  { label: 'DevOps & Cloud', value: 'devops' },
  { label: 'Cybersecurity', value: 'security' },
  { label: 'Data & Analytics', value: 'data' },
  { label: 'Mobile', value: 'mobile' },
] as const;

export function getCategoryImage(category?: string, customImage?: string | null): string {
  if (customImage && (customImage.startsWith('http') || customImage.startsWith('/'))) {
    return customImage;
  }
  const normalized = (category || 'backend').toLowerCase().replace(/\s+/g, '');
  const imageMap: Record<string, string> = {
    backend: 'backend',
    frontend: 'frontend',
    mobile: 'frontend',
    devops: 'devops',
    cloud: 'devops',
    security: 'cybersecurity',
    cybersecurity: 'cybersecurity',
    ai: 'dataanalysis',
    data: 'dataanalysis',
    dataanalysis: 'dataanalysis',
    drinks: 'drinks',
    culture: 'culture',
    film: 'film',
    food: 'food',
    music: 'music',
    travel: 'travel',
  };
  const file = imageMap[normalized] ?? 'backend';
  return `/images/categoryImages/${file}.jpg`;
}

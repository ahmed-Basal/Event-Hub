import { Activity } from './domain.models';

export const ACTIVITY_CATEGORIES = [
  { label: 'Backend', value: 'backend', color: 'emerald' },
  { label: 'Frontend', value: 'frontend', color: 'indigo' },
  { label: 'DevOps', value: 'devops', color: 'amber' },
  { label: 'Cybersecurity', value: 'cybersecurity', color: 'coral' },
  { label: 'Data Analysis', value: 'dataanalysis', color: 'indigo' },
  { label: 'Culture', value: 'culture', color: 'amber' },
  { label: 'Film', value: 'film', color: 'coral' },
  { label: 'Food', value: 'food', color: 'amber' },
  { label: 'Music', value: 'music', color: 'indigo' },
  { label: 'Travel', value: 'travel', color: 'emerald' },
  { label: 'Drinks', value: 'drinks', color: 'coral' },
] as const;

export const ACTIVITY_LEVELS = [
  { label: 'All Levels', value: 'All Levels' },
  { label: 'Beginner', value: 'Beginner' },
  { label: 'Intermediate', value: 'Intermediate' },
  { label: 'Advanced', value: 'Advanced' },
] as const;

export const ACTIVITY_CURRENCIES = [
  { label: 'USD ($)', value: 'usd' },
  { label: 'EGP', value: 'egp' },
] as const;

export const VENUE_PRESETS = [
  {
    name: 'The Greek Campus — Downtown',
    city: 'Cairo',
    venue: 'The Greek Campus, Tahrir, Downtown',
    latitude: 30.0444,
    longitude: 31.2357,
  },
  {
    name: 'Smart Village Conference Center',
    city: 'Giza',
    venue: 'Smart Village Building B148, 6th of October',
    latitude: 30.0715,
    longitude: 31.0169,
  },
  {
    name: 'New Cairo Tech District',
    city: 'New Cairo',
    venue: '5th Settlement Innovation Hub, Cairo',
    latitude: 30.0074,
    longitude: 31.4913,
  },
  {
    name: 'Bibliotheca Alexandrina Center',
    city: 'Alexandria',
    venue: 'Bibliotheca Alexandrina Conference Center',
    latitude: 31.2089,
    longitude: 29.9092,
  },
  {
    name: 'Maadi Engineering Loft',
    city: 'Cairo',
    venue: 'Road 9 Tech Hub, Maadi',
    latitude: 29.9602,
    longitude: 31.2569,
  },
  {
    name: 'Creativa Innovation Hub',
    city: 'Mansoura',
    venue: 'Creativa Hub, Mansoura University Campus',
    latitude: 31.0409,
    longitude: 31.3785,
  },
] as const;

export function formatActivityPrice(price?: number | null, currency?: string | null): string {
  if (!price || price <= 0) return 'Free';
  const code = (currency || 'usd').toLowerCase();
  if (code === 'egp') return `${price} EGP`;
  if (code === 'usd') return `$${price}`;
  return `${price} ${code.toUpperCase()}`;
}

export function getAvailabilityInfo(
  activity: Pick<Activity, 'maxCapacity' | 'attendees' | 'waitlistCount'>,
) {
  const attendeeCount = activity.attendees?.length ?? 0;
  if (!activity.maxCapacity || activity.maxCapacity <= 0) {
    return {
      label: 'Open Spots',
      spotsLeft: null as number | null,
      fillPercent: Math.min(100, attendeeCount * 10),
      isFull: false,
      isLow: false,
    };
  }
  const spotsLeft = Math.max(0, activity.maxCapacity - attendeeCount);
  const fillPercent = Math.min(100, Math.round((attendeeCount / activity.maxCapacity) * 100));
  if (spotsLeft === 0) {
    return {
      label:
        activity.waitlistCount && activity.waitlistCount > 0
          ? `Sold Out · ${activity.waitlistCount} waitlisted`
          : 'Sold Out · Waitlist Open',
      spotsLeft: 0,
      fillPercent: 100,
      isFull: true,
      isLow: false,
    };
  }
  return {
    label: `${spotsLeft} ${spotsLeft === 1 ? 'seat' : 'seats'} left`,
    spotsLeft,
    fillPercent,
    isFull: false,
    isLow: spotsLeft <= 8 || fillPercent >= 80,
  };
}

export function getCategoryImage(category?: string, customImage?: string | null): string {
  if (customImage && (customImage.startsWith('http') || customImage.startsWith('/'))) {
    return customImage;
  }
  const normalized = (category || 'backend').toLowerCase().replace(/\s+/g, '');
  const known = [
    'backend',
    'frontend',
    'devops',
    'cybersecurity',
    'dataanalysis',
    'drinks',
    'culture',
    'film',
    'food',
    'music',
    'travel',
  ];
  return known.includes(normalized)
    ? `/images/categoryImages/${normalized}.jpg`
    : '/images/categoryImages/backend.jpg';
}

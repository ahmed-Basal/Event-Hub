export interface EgyptHubPreset {
  name: string;
  venue: string;
  city: string;
  latitude: number;
  longitude: number;
}

export const EGYPT_HUB_PRESETS: EgyptHubPreset[] = [
  {
    name: 'The Greek Campus',
    venue: 'The Greek Campus, Downtown',
    city: 'Cairo',
    latitude: 30.0444,
    longitude: 31.2357,
  },
  {
    name: 'Smart Village',
    venue: 'Smart Village, Building B122',
    city: 'Giza',
    latitude: 30.0715,
    longitude: 31.0211,
  },
  {
    name: 'Creativa Innovation Hub',
    venue: 'Creativa Innovation Hub, Giza',
    city: 'Giza',
    latitude: 30.0273,
    longitude: 31.2089,
  },
  {
    name: 'Bibliotheca Alexandrina',
    venue: 'Bibliotheca Alexandrina Conference Center',
    city: 'Alexandria',
    latitude: 31.2089,
    longitude: 29.9092,
  },
  {
    name: 'AUC New Cairo',
    venue: 'AUC New Cairo, Bassily Auditorium',
    city: 'New Cairo',
    latitude: 30.0196,
    longitude: 31.4997,
  },
  {
    name: 'Consoleya Downtown',
    venue: 'Consoleya, El-Fadl St, Downtown',
    city: 'Cairo',
    latitude: 30.0468,
    longitude: 31.2405,
  },
];

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

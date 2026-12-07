import { Linking, Platform } from 'react-native';
import * as Calendar from 'expo-calendar';

export async function openVenueDirections(latitude: number, longitude: number, label: string) {
  const encodedLabel = encodeURIComponent(label);
  const url = Platform.select({
    ios: `maps:0,0?q=${encodedLabel}@${latitude},${longitude}`,
    android: `geo:${latitude},${longitude}?q=${latitude},${longitude}(${encodedLabel})`,
    default: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
  });

  if (url && (await Linking.canOpenURL(url))) {
    await Linking.openURL(url);
    return;
  }

  await Linking.openURL(
    `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
  );
}

export async function addEventToNativeCalendar(params: {
  title: string;
  startDate: Date;
  location: string;
  notes?: string;
}): Promise<{ added: boolean; message: string }> {
  try {
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    if (status !== 'granted') {
      return { added: false, message: 'Calendar permission is required to save this meetup.' };
    }

    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const writable =
      calendars.find((c) => c.allowsModifications && c.isPrimary) ??
      calendars.find((c) => c.allowsModifications);

    if (!writable) {
      return { added: false, message: 'No writable calendar found on this device.' };
    }

    const endDate = new Date(params.startDate.getTime() + 2 * 60 * 60 * 1000);
    await Calendar.createEventAsync(writable.id, {
      title: params.title,
      startDate: params.startDate,
      endDate,
      location: params.location,
      notes: params.notes,
      alarms: [{ relativeOffset: -60 }],
    });

    return { added: true, message: 'Added to your device calendar with a 1-hour reminder!' };
  } catch (error) {
    return {
      added: false,
      message: error instanceof Error ? error.message : 'Unable to add event to calendar.',
    };
  }
}

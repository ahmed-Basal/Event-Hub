import React from 'react';
import { Tabs } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { Bell, Compass, MapPin, Ticket, User } from 'lucide-react-native';
import { useGetNotificationsQuery } from '@/store/api/endpoints/notificationsApi';
import { colors } from '@/theme/tokens';

export default function TabsLayout() {
  const { isSignedIn } = useAuth();
  const { data: notificationsResp } = useGetNotificationsQuery(undefined, {
    skip: !isSignedIn,
    pollingInterval: 60_000,
  });

  const notifData = notificationsResp?.data;
  const unreadCount = isSignedIn
    ? typeof notifData?.unreadCount === 'number'
      ? notifData.unreadCount
      : Array.isArray(notifData?.items)
        ? notifData.items.filter((n) => !n.isRead).length
        : Array.isArray(notifData)
          ? notifData.filter((n) => !n.isRead).length
          : 0
    : 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textDim,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Discover',
          tabBarIcon: ({ color, size }) => <Compass size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'Map',
          tabBarIcon: ({ color, size }) => <MapPin size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="tickets"
        options={{
          title: 'Tickets',
          tabBarIcon: ({ color, size }) => <Ticket size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: 'Alerts',
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: '#FFFFFF', fontSize: 10 },
          tabBarIcon: ({ color, size }) => <Bell size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { LocateFixed, MapPin, Navigation, X } from 'lucide-react-native';
import { format } from 'date-fns';
import { NeonButton } from '@/components/common/NeonButton';
import { useGetActivitiesQuery } from '@/store/api/endpoints/activitiesApi';
import type { ActivityDto } from '@/store/api/types';
import { colors } from '@/theme/tokens';
import { haversineDistanceKm } from '@/utils/geo';
import { openVenueDirections } from '@/utils/nativeActions';

function buildLeafletHtml(activities: ActivityDto[], userCoords: { lat: number; lng: number } | null) {
  const markersJson = JSON.stringify(
    activities
      .filter((a) => Number.isFinite(a.latitude) && Number.isFinite(a.longitude))
      .map((a) => ({
        id: a.id,
        title: a.title,
        lat: a.latitude,
        lng: a.longitude,
        price: a.price,
      }))
  );
  const centerLat = userCoords?.lat ?? 30.0444;
  const centerLng = userCoords?.lng ?? 31.2357;

  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin:0; padding:0; width:100%; height:100%; background:#0A0E1A; }
    .neon-pin {
      width: 16px; height: 16px; border-radius: 50%;
      background: #0EA5E9; border: 3px solid #FFFFFF;
      box-shadow: 0 0 12px #0EA5E9;
    }
    .user-pin {
      width: 14px; height: 14px; border-radius: 50%;
      background: #14B8A6; border: 3px solid #FFFFFF;
      box-shadow: 0 0 12px #14B8A6;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false }).setView([${centerLat}, ${centerLng}], 11);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO'
    }).addTo(map);

    var userCoords = ${JSON.stringify(userCoords)};
    if (userCoords) {
      L.marker([userCoords.lat, userCoords.lng], {
        icon: L.divIcon({ className: 'user-pin', iconSize: [14, 14] })
      }).addTo(map);
    }

    var markers = ${markersJson};
    markers.forEach(function(m) {
      var marker = L.marker([m.lat, m.lng], {
        icon: L.divIcon({ className: 'neon-pin', iconSize: [16, 16] })
      }).addTo(map);
      marker.on('click', function() {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', id: m.id }));
      });
    });
  </script>
</body>
</html>`;
}

export default function MapScreen() {
  const router = useRouter();
  const { data } = useGetActivitiesQuery({ pageNumber: 1, pageSize: 50 });
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activities = useMemo(() => {
    const list = data?.data ?? [];
    if (!userCoords) return list;
    return [...list].sort(
      (a, b) =>
        haversineDistanceKm(userCoords.lat, userCoords.lng, a.latitude, a.longitude) -
        haversineDistanceKm(userCoords.lat, userCoords.lng, b.latitude, b.longitude)
    );
  }, [data?.data, userCoords]);

  const selectedActivity = useMemo(
    () => activities.find((a) => a.id === selectedId) ?? null,
    [activities, selectedId]
  );

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({});
      setUserCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
    } catch {
      // ignore location errors on simulators without GPS
    } finally {
      setLocating(false);
    }
  };

  const handleWebViewMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as { type?: string; id?: string };
      if (parsed.type === 'select' && parsed.id) {
        setSelectedId(parsed.id);
      }
    } catch {
      // ignore malformed messages
    }
  };

  const mapHtml = useMemo(
    () => buildLeafletHtml(activities, userCoords),
    [activities, userCoords]
  );

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-row items-center justify-between px-4 pb-2 pt-3">
        <View>
          <Text className="text-lg font-bold text-white">Egypt Meetup Map</Text>
          <Text className="text-xs text-muted">
            {activities.length} events · Free OpenStreetMap ($0/mo)
          </Text>
        </View>
        <Pressable
          onPress={handleLocateMe}
          className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ${
            userCoords ? 'border-accent bg-accent/20' : 'border-white/10 bg-surface'
          }`}
        >
          <LocateFixed size={14} color={userCoords ? colors.accent : colors.textMuted} />
          <Text className={`text-xs font-semibold ${userCoords ? 'text-accent' : 'text-muted'}`}>
            {locating ? 'Locating...' : userCoords ? 'Near Me On' : 'Near Me'}
          </Text>
        </Pressable>
      </View>

      {/* Quick horizontal chips sorted by distance when GPS active */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="max-h-12 pb-2"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {activities.slice(0, 10).map((item) => {
          const dist = userCoords
            ? `${haversineDistanceKm(userCoords.lat, userCoords.lng, item.latitude, item.longitude)} km`
            : item.city;
          const active = item.id === selectedId;
          return (
            <Pressable
              key={item.id}
              onPress={() => setSelectedId(item.id)}
              className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ${
                active ? 'border-primary bg-primary/20' : 'border-white/10 bg-surface'
              }`}
            >
              <MapPin size={12} color={active ? colors.primary : colors.accent} />
              <Text className="max-w-[140px] text-xs font-medium text-white" numberOfLines={1}>
                {item.title}
              </Text>
              <Text className="text-[10px] text-muted">{dist}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View className="flex-1 overflow-hidden">
        <WebView
          originWhitelist={['*']}
          source={{ html: mapHtml }}
          onMessage={handleWebViewMessage}
          style={{ flex: 1, backgroundColor: colors.bg }}
        />

        {selectedActivity ? (
          <View className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/15 bg-surface p-4 shadow-lg">
            <View className="mb-1.5 flex-row items-start justify-between gap-2">
              <Text className="flex-1 text-base font-bold text-white" numberOfLines={2}>
                {selectedActivity.title}
              </Text>
              <Pressable onPress={() => setSelectedId(null)} hitSlop={8}>
                <X size={18} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text className="mb-1 text-xs text-muted">
              {format(new Date(selectedActivity.date), 'EEE, MMM d · h:mm a')}
            </Text>
            <Text className="mb-3 text-xs text-accent">
              {selectedActivity.venue}, {selectedActivity.city}
              {userCoords
                ? ` · ${haversineDistanceKm(
                    userCoords.lat,
                    userCoords.lng,
                    selectedActivity.latitude,
                    selectedActivity.longitude
                  )} km away`
                : ''}
            </Text>
            <View className="flex-row gap-2.5">
              <Pressable
                onPress={() =>
                  void openVenueDirections(
                    selectedActivity.latitude,
                    selectedActivity.longitude,
                    `${selectedActivity.venue}, ${selectedActivity.city}`
                  )
                }
                className="flex-row items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-elevated px-4 py-3"
              >
                <Navigation size={15} color={colors.accent} />
                <Text className="text-xs font-semibold text-white">Directions</Text>
              </Pressable>
              <NeonButton
                title="Open Meetup"
                onPress={() => router.push(`/activities/${selectedActivity.id}` as never)}
                className="flex-1"
              />
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

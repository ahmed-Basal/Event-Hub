import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Sparkles } from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { useAppDispatch } from '@/store/hooks';
import { completeOnboarding } from '@/store/slices/preferencesSlice';
import { colors, EGYPT_CITIES, EGYPT_TECH_TRACKS } from '@/theme/tokens';

export default function OnboardingScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [selectedTracks, setSelectedTracks] = useState<string[]>(['.NET', 'React', 'Mobile']);
  const [selectedCity, setSelectedCity] = useState<string | null>('Cairo');

  const toggleTrack = (track: string) => {
    void Haptics.selectionAsync();
    setSelectedTracks((prev) =>
      prev.includes(track) ? prev.filter((t) => t !== track) : [...prev, track]
    );
  };

  const handleFinish = () => {
    dispatch(
      completeOnboarding({
        favoriteTracks: selectedTracks,
        preferredCity: selectedCity,
      })
    );
    router.replace('/(tabs)');
  };

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
    >
      <View className="mb-6 mt-4 flex-row items-center gap-2">
        <Sparkles size={22} color={colors.primary} />
        <Text className="text-xs font-bold uppercase tracking-widest text-primary">
          DevMeet Egypt
        </Text>
      </View>

      <Text className="mb-2 text-3xl font-bold text-white">
        Tailor your developer feed
      </Text>
      <Text className="mb-8 text-sm leading-5 text-muted">
        Pick your favorite tech tracks and city in Egypt to power your personalized &quot;For You&quot; meetups.
      </Text>

      <Text className="mb-3 text-sm font-semibold text-white">Favorite Tracks</Text>
      <View className="mb-8 flex-row flex-wrap gap-2.5">
        {EGYPT_TECH_TRACKS.map((track) => {
          const active = selectedTracks.includes(track);
          return (
            <Pressable
              key={track}
              onPress={() => toggleTrack(track)}
              className={`rounded-full border px-4 py-2 ${
                active
                  ? 'border-primary bg-primary/20'
                  : 'border-white/10 bg-surface'
              }`}
            >
              <Text className={`text-sm font-medium ${active ? 'text-primary' : 'text-muted'}`}>
                {track}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-3 text-sm font-semibold text-white">Preferred City</Text>
      <View className="mb-10 flex-row flex-wrap gap-2.5">
        {EGYPT_CITIES.map((city) => {
          const active = selectedCity === city;
          return (
            <Pressable
              key={city}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedCity(active ? null : city);
              }}
              className={`rounded-full border px-4 py-2 ${
                active
                  ? 'border-accent bg-accent/20'
                  : 'border-white/10 bg-surface'
              }`}
            >
              <Text className={`text-sm font-medium ${active ? 'text-accent' : 'text-muted'}`}>
                {city}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <NeonButton title="Start Exploring Meetups" onPress={handleFinish} />
      <Pressable
        onPress={() => {
          dispatch(completeOnboarding({ favoriteTracks: [], preferredCity: null }));
          router.replace('/(tabs)');
        }}
        className="mt-4 items-center py-2"
      >
        <Text className="text-xs font-medium text-dim">Skip for now</Text>
      </Pressable>
    </ScrollView>
  );
}

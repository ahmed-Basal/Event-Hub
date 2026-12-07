import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import { Camera, ImageIcon, MapPin } from 'lucide-react-native';
import { NeonButton } from '@/components/common/NeonButton';
import { API_BASE_URL, getAuthToken } from '@/store/api/baseApi';
import type { CreateActivityBody } from '@/store/api/endpoints/activitiesApi';
import { colors, EGYPT_TECH_TRACKS } from '@/theme/tokens';
import { EGYPT_HUB_PRESETS } from '@/utils/geo';
import { resolveMediaUrl } from '@/utils/mediaUrl';

const eventSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(150),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  category: z.string().min(1, 'Select a tech track'),
  dateIso: z.string().min(10, 'Enter ISO date (e.g. 2026-12-20T18:00)'),
  city: z.string().min(2, 'City is required'),
  venue: z.string().min(2, 'Venue is required'),
  latitude: z.string(),
  longitude: z.string(),
  level: z.string().min(1),
  isPaid: z.boolean(),
  price: z.string(),
  currency: z.string().min(3).max(10),
  maxCapacity: z.string(),
  tags: z.string(),
});

type EventFormValues = z.infer<typeof eventSchema>;

interface EventFormProps {
  initialValues?: Partial<CreateActivityBody>;
  submitLabel: string;
  isSubmitting: boolean;
  onSubmit: (payload: CreateActivityBody) => Promise<void>;
}

const LEVELS = ['All Levels', 'Beginner', 'Intermediate', 'Advanced'];

export function EventForm({
  initialValues,
  submitLabel,
  isSubmitting,
  onSubmit,
}: EventFormProps) {
  const [coverUrl, setCoverUrl] = useState<string | undefined>(initialValues?.image ?? undefined);
  const [uploadingCover, setUploadingCover] = useState(false);

  const defaultDate = initialValues?.date
    ? initialValues.date.slice(0, 16)
    : new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 16);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      title: initialValues?.title ?? '',
      description: initialValues?.description ?? '',
      category: initialValues?.category ?? '.NET',
      dateIso: defaultDate,
      city: initialValues?.city ?? 'Cairo',
      venue: initialValues?.venue ?? 'The Greek Campus, Downtown',
      latitude: String(initialValues?.latitude ?? 30.0444),
      longitude: String(initialValues?.longitude ?? 31.2357),
      level: initialValues?.level ?? 'All Levels',
      isPaid: (initialValues?.price ?? 0) > 0,
      price: String(initialValues?.price ?? 0),
      currency: (initialValues?.currency ?? 'egp').toUpperCase(),
      maxCapacity: initialValues?.maxCapacity ? String(initialValues.maxCapacity) : '',
      tags: (initialValues?.tags ?? []).join(', '),
    },
  });

  const isPaid = watch('isPaid');
  const selectedCategory = watch('category');
  const selectedLevel = watch('level');

  const handlePickCover = async (source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Needed', 'Camera permission is required to capture a cover photo.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Needed', 'Gallery permission is required to pick a cover photo.');
          return;
        }
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [16, 9], quality: 0.9 })
          : await ImagePicker.launchImageLibraryAsync({
              allowsEditing: true,
              aspect: [16, 9],
              quality: 0.9,
            });

      if (result.canceled || !result.assets[0]) return;

      setUploadingCover(true);
      const asset = result.assets[0];
      const compressed = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 1280 } }],
        { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG }
      );

      const token = await getAuthToken();
      const formData = new FormData();
      if (Platform.OS === 'web') {
        const blob = await fetch(compressed.uri).then((r) => r.blob());
        formData.append('File', blob, `cover-${Date.now()}.jpg`);
      } else {
        formData.append('File', {
          uri: compressed.uri,
          name: `cover-${Date.now()}.jpg`,
          type: 'image/jpeg',
        } as unknown as Blob);
      }

      const uploadResp = await fetch(`${API_BASE_URL}/activities/upload-cover`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });

      const json = (await uploadResp.json()) as {
        succeeded?: boolean;
        message?: string;
        data?: { url: string };
      };

      if (!uploadResp.ok || !json.data?.url) {
        Alert.alert('Upload Failed', json.message ?? 'Could not upload cover image.');
        return;
      }

      setCoverUrl(json.data.url);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert('Upload Error', err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleFormSubmit = async (values: EventFormValues) => {
    const parsedDate = new Date(values.dateIso);
    if (Number.isNaN(parsedDate.getTime())) {
      Alert.alert('Invalid Date', 'Please enter a valid date in YYYY-MM-DDTHH:mm format.');
      return;
    }

    const lat = Number(values.latitude);
    const lng = Number(values.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      Alert.alert('Invalid Coordinates', 'Latitude and Longitude must be valid numbers.');
      return;
    }

    const cap = values.maxCapacity.trim() ? Number(values.maxCapacity.trim()) : null;
    const price = values.isPaid ? Math.max(0, Number(values.price) || 0) : 0;

    await onSubmit({
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category,
      date: parsedDate.toISOString(),
      city: values.city.trim(),
      venue: values.venue.trim(),
      latitude: lat,
      longitude: lng,
      level: values.level,
      price,
      currency: values.currency.trim().toLowerCase() || 'egp',
      maxCapacity: cap && cap > 0 ? cap : null,
      tags: values.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20),
      image: coverUrl,
    });
  };

  const previewUrl = resolveMediaUrl(coverUrl);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-bg"
    >
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 48 }}>
        {/* Cover Upload */}
        <Text className="mb-2 mt-2 text-xs font-bold uppercase text-muted">Cover Image</Text>
        {previewUrl ? (
          <Image
            source={{ uri: previewUrl }}
            className="mb-2.5 h-44 w-full rounded-2xl bg-elevated"
            resizeMode="cover"
          />
        ) : null}
        <View className="mb-5 flex-row gap-2.5">
          <Pressable
            onPress={() => void handlePickCover('gallery')}
            disabled={uploadingCover}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-white/15 bg-surface py-3"
          >
            <ImageIcon size={16} color={colors.primary} />
            <Text className="text-xs font-semibold text-white">
              {uploadingCover ? 'Compressing...' : 'Pick from Gallery'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void handlePickCover('camera')}
            disabled={uploadingCover}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-white/15 bg-surface py-3"
          >
            <Camera size={16} color={colors.accent} />
            <Text className="text-xs font-semibold text-white">Take Photo</Text>
          </Pressable>
        </View>

        {/* Title */}
        <Text className="mb-1.5 text-xs font-bold uppercase text-muted">Title</Text>
        <Controller
          control={control}
          name="title"
          render={({ field: { onChange, value } }) => (
            <TextInput
              value={value}
              onChangeText={onChange}
              placeholder="e.g. Cairo .NET 11 Deep Dive"
              placeholderTextColor={colors.textDim}
              className="mb-1 rounded-xl border border-white/10 bg-surface px-4 py-3 text-white"
            />
          )}
        />
        {errors.title ? <Text className="mb-3 text-xs text-danger">{errors.title.message}</Text> : <View className="mb-3" />}

        {/* Track */}
        <Text className="mb-2 text-xs font-bold uppercase text-muted">Tech Track</Text>
        <View className="mb-4 flex-row flex-wrap gap-2">
          {EGYPT_TECH_TRACKS.map((track) => {
            const active = selectedCategory === track;
            return (
              <Pressable
                key={track}
                onPress={() => setValue('category', track)}
                className={`rounded-full border px-3.5 py-1.5 ${
                  active ? 'border-primary bg-primary/20' : 'border-white/10 bg-surface'
                }`}
              >
                <Text className={`text-xs font-semibold ${active ? 'text-primary' : 'text-muted'}`}>
                  {track}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Description */}
        <Text className="mb-1.5 text-xs font-bold uppercase text-muted">Description</Text>
        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, value } }) => (
            <TextInput
              value={value}
              onChangeText={onChange}
              multiline
              numberOfLines={4}
              placeholder="Agenda, speakers, prerequisites..."
              placeholderTextColor={colors.textDim}
              textAlignVertical="top"
              className="mb-1 min-h-[96px] rounded-xl border border-white/10 bg-surface px-4 py-3 text-white"
            />
          )}
        />
        {errors.description ? (
          <Text className="mb-3 text-xs text-danger">{errors.description.message}</Text>
        ) : (
          <View className="mb-3" />
        )}

        {/* Date/Time */}
        <Text className="mb-1.5 text-xs font-bold uppercase text-muted">
          Date &amp; Time (YYYY-MM-DDTHH:mm)
        </Text>
        <Controller
          control={control}
          name="dateIso"
          render={({ field: { onChange, value } }) => (
            <TextInput
              value={value}
              onChangeText={onChange}
              placeholder="2026-12-20T18:00"
              placeholderTextColor={colors.textDim}
              className="mb-4 rounded-xl border border-white/10 bg-surface px-4 py-3 text-white"
            />
          )}
        />

        {/* Egyptian Tech Hub Presets */}
        <View className="mb-2 flex-row items-center gap-1.5">
          <MapPin size={14} color={colors.accent} />
          <Text className="text-xs font-bold uppercase text-accent">
            Egyptian Tech Hub Presets (1-Tap Fill)
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-4"
          contentContainerStyle={{ gap: 8 }}
        >
          {EGYPT_HUB_PRESETS.map((hub) => (
            <Pressable
              key={hub.name}
              onPress={() => {
                void Haptics.selectionAsync();
                setValue('city', hub.city);
                setValue('venue', hub.venue);
                setValue('latitude', String(hub.latitude));
                setValue('longitude', String(hub.longitude));
              }}
              className="rounded-xl border border-accent/30 bg-surface px-3.5 py-2.5"
            >
              <Text className="text-xs font-bold text-white">{hub.name}</Text>
              <Text className="text-[10px] text-muted">{hub.city}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View className="mb-3 flex-row gap-2.5">
          <View className="flex-1">
            <Text className="mb-1 text-xs font-bold uppercase text-muted">City</Text>
            <Controller
              control={control}
              name="city"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                />
              )}
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-xs font-bold uppercase text-muted">Venue</Text>
            <Controller
              control={control}
              name="venue"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                />
              )}
            />
          </View>
        </View>

        <View className="mb-4 flex-row gap-2.5">
          <View className="flex-1">
            <Text className="mb-1 text-xs font-bold uppercase text-muted">Latitude</Text>
            <Controller
              control={control}
              name="latitude"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="numeric"
                  className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                />
              )}
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-xs font-bold uppercase text-muted">Longitude</Text>
            <Controller
              control={control}
              name="longitude"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="numeric"
                  className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                />
              )}
            />
          </View>
        </View>

        {/* Level */}
        <Text className="mb-2 text-xs font-bold uppercase text-muted">Experience Level</Text>
        <View className="mb-4 flex-row flex-wrap gap-2">
          {LEVELS.map((lvl) => {
            const active = selectedLevel === lvl;
            return (
              <Pressable
                key={lvl}
                onPress={() => setValue('level', lvl)}
                className={`rounded-full border px-3 py-1.5 ${
                  active ? 'border-accent bg-accent/20' : 'border-white/10 bg-surface'
                }`}
              >
                <Text className={`text-xs font-semibold ${active ? 'text-accent' : 'text-muted'}`}>
                  {lvl}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Pricing */}
        <View className="mb-3 flex-row items-center justify-between rounded-xl border border-white/10 bg-surface px-4 py-3">
          <View>
            <Text className="text-sm font-bold text-white">Paid Ticketed Event</Text>
            <Text className="text-xs text-muted">Enable Stripe / Sandbox ticket checkout</Text>
          </View>
          <Controller
            control={control}
            name="isPaid"
            render={({ field: { onChange, value } }) => (
              <Switch
                value={value}
                onValueChange={onChange}
                trackColor={{ false: '#1C2640', true: colors.primary }}
              />
            )}
          />
        </View>

        {isPaid ? (
          <View className="mb-4 flex-row gap-2.5">
            <View className="flex-1">
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Price</Text>
              <Controller
                control={control}
                name="price"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    keyboardType="numeric"
                    className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                  />
                )}
              />
            </View>
            <View className="w-28">
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Currency</Text>
              <Controller
                control={control}
                name="currency"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    autoCapitalize="characters"
                    className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                  />
                )}
              />
            </View>
          </View>
        ) : null}

        <View className="mb-4 flex-row gap-2.5">
          <View className="flex-1">
            <Text className="mb-1 text-xs font-bold uppercase text-muted">
              Max Capacity (optional)
            </Text>
            <Controller
              control={control}
              name="maxCapacity"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="number-pad"
                  placeholder="Unlimited"
                  placeholderTextColor={colors.textDim}
                  className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                />
              )}
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-xs font-bold uppercase text-muted">
              Tags (comma separated)
            </Text>
            <Controller
              control={control}
              name="tags"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  placeholder="dotnet, azure, cairo"
                  placeholderTextColor={colors.textDim}
                  className="rounded-xl border border-white/10 bg-surface px-3.5 py-3 text-white"
                />
              )}
            />
          </View>
        </View>

        <NeonButton
          title={submitLabel}
          onPress={handleSubmit(handleFormSubmit)}
          loading={isSubmitting}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

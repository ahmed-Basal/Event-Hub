'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import {
  CloudUpload as CloudUploadIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import { toast } from 'react-toastify';
import {
  activitiesApi,
  ACTIVITY_CATEGORIES,
  ACTIVITY_CURRENCIES,
  ACTIVITY_LEVELS,
  getCategoryImage,
} from '@modules/activities';
import { localInputToUtcIso, utcToLocalInputValue } from '@/core/utils/dateUtils';
import { tokens } from '@/theme/tokens';
import FormTextField from '@/ui/form/FormTextField';
import FormSelectField from '@/ui/form/FormSelectField';

const EGYPT_CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Cairo: { lat: 30.0444, lng: 31.2357 },
  Alexandria: { lat: 31.2001, lng: 29.9187 },
  Giza: { lat: 30.0131, lng: 31.2089 },
  'New Cairo': { lat: 30.0074, lng: 31.4913 },
  '6th of October': { lat: 29.9285, lng: 30.9188 },
  'Sheikh Zayed': { lat: 30.0449, lng: 30.9794 },
  Mansoura: { lat: 31.0409, lng: 31.3785 },
  Assiut: { lat: 27.1783, lng: 31.1859 },
  Tanta: { lat: 30.7865, lng: 31.0004 },
  'Port Said': { lat: 31.2653, lng: 32.3019 },
  Ismailia: { lat: 30.5965, lng: 32.2715 },
  Aswan: { lat: 24.0889, lng: 32.8998 },
  Luxor: { lat: 25.6872, lng: 32.6396 },
  Hurghada: { lat: 27.2579, lng: 33.8116 },
  'Sharm El Sheikh': { lat: 27.9158, lng: 34.33 },
};

const CITY_OPTIONS = Object.keys(EGYPT_CITY_COORDS);

const VENUES_BY_CITY: Record<string, string[]> = {
  Cairo: [
    'The Greek Campus, Downtown',
    'Smart Village Tech Hub',
    'Zamalek Coworking Space',
    'Maadi Tech Loft',
    'Consoleya, Downtown',
    'District Coworking Space',
  ],
  Alexandria: [
    'Bibliotheca Alexandrina Conference Center',
    'Creativa Alexandria Hub',
    'Smouha Tech Hub',
  ],
  Giza: ['Creativa Innovation Hub', 'Cairo University Tech Park', 'Dokki Co-working Space'],
  'New Cairo': ['AUC New Cairo Campus', 'Fifth Settlement Tech Hub', 'Cairo Festival City Hub'],
};

const DEFAULT_VENUES = [
  'The Greek Campus, Downtown',
  'Smart Village Tech Hub',
  'Creativa Innovation Hub',
  'Zamalek Coworking Space',
  'Bibliotheca Alexandrina Conference Center',
];

const schema = z.object({
  title: z.string().min(3, 'Title is required'),
  description: z.string().min(5, 'Description is required'),
  category: z.string().min(1, 'Category is required'),
  level: z.string().min(1, 'Level is required'),
  date: z.string().min(1, 'Date is required'),
  city: z.string().min(2, 'City is required'),
  venue: z.string().min(2, 'Venue is required'),
  price: z.coerce.number().min(0, 'Price must be 0 or greater'),
  currency: z.string().min(1, 'Currency is required'),
  maxCapacity: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive('Capacity must be at least 1').nullable().optional()
  ),
  image: z.string().optional(),
  tagsInput: z.string().optional(),
  latitude: z.number(),
  longitude: z.number(),
});

type FormValues = z.infer<typeof schema>;

function parseTags(raw?: string): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean)
    )
  ).slice(0, 20);
}

export default function ActivityFormClient({ activityId }: { activityId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(activityId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  const { data: existing, isLoading: existingLoading, isError: existingError } = useQuery({
    queryKey: ['activities', activityId],
    queryFn: () => activitiesApi.details(activityId!),
    enabled: isEdit,
  });

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: {
      title: '',
      description: '',
      category: 'backend',
      level: 'All Levels',
      date: '',
      city: 'Cairo',
      venue: '',
      price: 0,
      currency: 'egp',
      maxCapacity: null,
      image: '',
      tagsInput: '',
      latitude: 30.0444,
      longitude: 31.2357,
    },
  });

  useEffect(() => {
    if (!isEdit) {
      setValue('date', utcToLocalInputValue(new Date(Date.now() + 86400_000).toISOString()));
    }
  }, [isEdit, setValue]);

  useEffect(() => {
    if (existing) {
      reset({
        title: existing.title,
        description: existing.description,
        category: existing.category,
        level: existing.level || 'All Levels',
        date: utcToLocalInputValue(existing.date),
        city: existing.city,
        venue: existing.venue,
        price: existing.price ?? 0,
        currency: (existing.currency || 'usd').toLowerCase(),
        maxCapacity: existing.maxCapacity ?? null,
        image: existing.image || '',
        tagsInput: existing.tags?.join(', ') || '',
        latitude: existing.latitude,
        longitude: existing.longitude,
      });
    }
  }, [existing, reset]);

  const selectedCity = watch('city');
  const selectedCategory = watch('category');
  const imageValue = watch('image');
  const tagsInput = watch('tagsInput');
  const venueOptions = VENUES_BY_CITY[selectedCity] ?? DEFAULT_VENUES;
  const previewSrc = getCategoryImage(selectedCategory, imageValue);
  const parsedTags = parseTags(tagsInput);

  const handleCoverFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingCover(true);
    try {
      const uploaded = await activitiesApi.uploadCover(file);
      if (uploaded?.url) {
        setValue('image', uploaded.url, { shouldDirty: true });
        toast.success('Event cover uploaded!');
      }
    } catch {
      // Handled by axios interceptor
    } finally {
      setUploadingCover(false);
    }
  };

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        title: values.title,
        description: values.description,
        category: values.category,
        level: values.level,
        date: localInputToUtcIso(values.date),
        city: values.city,
        venue: values.venue,
        latitude: values.latitude,
        longitude: values.longitude,
        price: values.price,
        currency: values.currency,
        maxCapacity: values.maxCapacity ?? null,
        image: values.image?.trim() || undefined,
        tags: parseTags(values.tagsInput),
      };
      return isEdit
        ? activitiesApi.update(activityId!, payload)
        : activitiesApi.create(payload);
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      queryClient.invalidateQueries({ queryKey: ['home-activities'] });
      toast.success(isEdit ? 'Activity updated!' : 'Activity created!');
      router.push(`/activities/${isEdit ? activityId : id}`);
    },
  });

  if (isEdit && existingLoading) {
    return (
      <Paper sx={{ maxWidth: 720, mx: 'auto', p: { xs: 2.5, sm: 4 }, borderRadius: '18px' }}>
        <Typography variant="body1" color="text.secondary">
          Loading event details...
        </Typography>
      </Paper>
    );
  }

  if (isEdit && existingError) {
    return (
      <Paper sx={{ maxWidth: 720, mx: 'auto', p: { xs: 2.5, sm: 4 }, borderRadius: '18px', textAlign: 'center' }}>
        <Typography variant="h6" fontWeight={700} color="error" gutterBottom>
          Failed to load activity
        </Typography>
        <Button variant="outlined" onClick={() => router.push('/activities')}>
          Back to Activities
        </Button>
      </Paper>
    );
  }

  return (
    <Paper sx={{ maxWidth: 720, mx: 'auto', p: { xs: 2.5, sm: 4 }, borderRadius: '18px' }}>
      <Typography variant="h5" fontWeight={700} color={tokens.primaryLight} mb={3}>
        {isEdit ? 'Edit Activity' : 'Create Activity'}
      </Typography>

      <Box
        component="form"
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
      >
        {/* Cover Image Upload & Live Preview */}
        <Box
          sx={{
            p: 2,
            borderRadius: '14px',
            bgcolor: tokens.surface2,
            border: `1px solid ${tokens.border}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 1.75,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="subtitle2" fontWeight={700}>
              Event Cover Image
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                hidden
                onChange={handleCoverFileChange}
              />
              <Button
                variant="outlined"
                size="small"
                disabled={uploadingCover}
                startIcon={uploadingCover ? <CircularProgress size={16} /> : <CloudUploadIcon />}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingCover ? 'Uploading...' : 'Upload Cover Image'}
              </Button>
              {imageValue && (
                <Button
                  variant="outlined"
                  size="small"
                  color="secondary"
                  startIcon={<DeleteIcon />}
                  onClick={() => setValue('image', '', { shouldDirty: true })}
                >
                  Remove
                </Button>
              )}
            </Box>
          </Box>

          <Box
            sx={{
              position: 'relative',
              width: '100%',
              aspectRatio: '16 / 9',
              maxHeight: 220,
              borderRadius: '12px',
              overflow: 'hidden',
              border: `1px solid ${tokens.border}`,
            }}
          >
            <Image
              src={previewSrc}
              alt="Event cover preview"
              fill
              sizes="680px"
              unoptimized={previewSrc.startsWith('/api/proxy/') || previewSrc.startsWith('data:')}
              style={{ objectFit: 'cover' }}
            />
          </Box>

          <FormTextField
            name="image"
            control={control}
            label="Or paste image URL (https://...)"
            placeholder="Leave empty to use the category cover"
          />
        </Box>

        <FormTextField name="title" control={control} label="Title" />
        <FormTextField name="description" control={control} label="Description" multiline rows={3} />

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 180 }}>
            <FormSelectField
              name="category"
              control={control}
              label="Category"
              options={ACTIVITY_CATEGORIES}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 180 }}>
            <FormSelectField
              name="level"
              control={control}
              label="Level"
              options={ACTIVITY_LEVELS}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 210 }}>
            <FormTextField
              name="date"
              control={control}
              type="datetime-local"
              label="Date & Time"
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 200 }}>
            <Controller
              name="city"
              control={control}
              render={({ field, fieldState }) => (
                <Autocomplete
                  freeSolo
                  options={CITY_OPTIONS}
                  value={field.value || ''}
                  onChange={(_, newValue) => {
                    const cityVal = newValue ?? '';
                    field.onChange(cityVal);
                    const coords = EGYPT_CITY_COORDS[cityVal];
                    if (coords) {
                      setValue('latitude', coords.lat);
                      setValue('longitude', coords.lng);
                    }
                  }}
                  onInputChange={(_, inputValue) => {
                    field.onChange(inputValue);
                    const coords = EGYPT_CITY_COORDS[inputValue];
                    if (coords) {
                      setValue('latitude', coords.lat);
                      setValue('longitude', coords.lng);
                    }
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="City"
                      fullWidth
                      error={Boolean(fieldState.error)}
                      helperText={fieldState.error?.message}
                    />
                  )}
                />
              )}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 200 }}>
            <Controller
              name="venue"
              control={control}
              render={({ field, fieldState }) => (
                <Autocomplete
                  freeSolo
                  options={venueOptions}
                  value={field.value || ''}
                  onChange={(_, newValue) => field.onChange(newValue ?? '')}
                  onInputChange={(_, inputValue) => field.onChange(inputValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Venue"
                      fullWidth
                      error={Boolean(fieldState.error)}
                      helperText={fieldState.error?.message}
                    />
                  )}
                />
              )}
            />
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 160 }}>
            <FormTextField
              name="price"
              control={control}
              type="number"
              label="Ticket Price (0 = Free)"
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 150 }}>
            <FormSelectField
              name="currency"
              control={control}
              label="Currency"
              options={ACTIVITY_CURRENCIES}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 190 }}>
            <FormTextField
              name="maxCapacity"
              control={control}
              type="number"
              label="Max Capacity"
              placeholder="Leave empty for unlimited"
            />
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <FormTextField
            name="tagsInput"
            control={control}
            label="Tags (comma-separated, e.g. dotnet, react, cairo)"
          />
          {parsedTags.length > 0 && (
            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
              {parsedTags.map((tag) => (
                <Chip
                  key={tag}
                  size="small"
                  label={`#${tag}`}
                  sx={{
                    bgcolor: `${tokens.primary}1a`,
                    color: tokens.primaryLight,
                    border: `1px solid ${tokens.primary}44`,
                  }}
                />
              ))}
            </Box>
          )}
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1 }}>
          <Button variant="outlined" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting || mutation.isPending || uploadingCover}
          >
            {mutation.isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Activity'}
          </Button>
        </Box>
      </Box>
    </Paper>
  );
}

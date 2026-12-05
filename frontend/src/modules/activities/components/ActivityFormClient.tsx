'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Autocomplete, Box, Button, Paper, TextField, Typography } from '@mui/material';
import { toast } from 'react-toastify';
import { activitiesApi } from '@modules/activities';
import { ACTIVITY_CATEGORIES } from '@modules/activities';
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
  date: z.string().min(1, 'Date is required'),
  city: z.string().min(2, 'City is required'),
  venue: z.string().min(2, 'Venue is required'),
  price: z.coerce.number().min(0, 'Price must be 0 or greater'),
  latitude: z.number(),
  longitude: z.number(),
});

type FormValues = z.infer<typeof schema>;

export default function ActivityFormClient({ activityId }: { activityId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(activityId);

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
      date: '',
      city: 'Cairo',
      venue: '',
      price: 0,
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
        date: utcToLocalInputValue(existing.date),
        city: existing.city,
        venue: existing.venue,
        price: existing.price ?? 0,
        latitude: existing.latitude,
        longitude: existing.longitude,
      });
    }
  }, [existing, reset]);

  const selectedCity = watch('city');
  const venueOptions = VENUES_BY_CITY[selectedCity] ?? DEFAULT_VENUES;

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        ...values,
        date: localInputToUtcIso(values.date),
      };
      return isEdit
        ? activitiesApi.update(activityId!, payload)
        : activitiesApi.create(payload);
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      toast.success(isEdit ? 'Activity updated!' : 'Activity created!');
      router.push(`/activities/${isEdit ? activityId : id}`);
    },
  });

  if (isEdit && existingLoading) {
    return (
      <Paper sx={{ maxWidth: 680, mx: 'auto', p: { xs: 2.5, sm: 4 }, borderRadius: '18px' }}>
        <Typography variant="body1" color="text.secondary">
          Loading event details...
        </Typography>
      </Paper>
    );
  }

  if (isEdit && existingError) {
    return (
      <Paper sx={{ maxWidth: 680, mx: 'auto', p: { xs: 2.5, sm: 4 }, borderRadius: '18px', textAlign: 'center' }}>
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
    <Paper sx={{ maxWidth: 680, mx: 'auto', p: { xs: 2.5, sm: 4 }, borderRadius: '18px' }}>
      <Typography variant="h5" fontWeight={700} color={tokens.primaryLight} mb={3}>
        {isEdit ? 'Edit Activity' : 'Create Activity'}
      </Typography>

      <Box
        component="form"
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
      >
        <FormTextField name="title" control={control} label="Title" />
        <FormTextField name="description" control={control} label="Description" multiline rows={3} />

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 200 }}>
            <FormSelectField
              name="category"
              control={control}
              label="Category"
              options={ACTIVITY_CATEGORIES}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 220 }}>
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

        <FormTextField
          name="price"
          control={control}
          type="number"
          label="Ticket Price in USD (0 = Free)"
        />

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1 }}>
          <Button variant="outlined" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting || mutation.isPending}
          >
            {mutation.isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Activity'}
          </Button>
        </Box>
      </Box>
    </Paper>
  );
}

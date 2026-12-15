'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Grid,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Paper,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import {
  CalendarToday as CalendarTodayIcon,
  CheckCircle as CheckCircleIcon,
  ConfirmationNumber as TicketIcon,
  Info as InfoIcon,
  Place as PlaceIcon,
} from '@mui/icons-material';
import { toast } from 'react-toastify';
import { activitiesApi, formatActivityPrice, getAvailabilityInfo, getCategoryImage, type Activity } from '@modules/activities';
import { paymentsApi, type CheckInTicketResult } from '@modules/payments';
import { useAccount } from '@modules/identity';
import UserAvatar from '@/ui/UserAvatar';
import { formatLocalDateTime, formatUtcDateTime } from '@/core/utils/dateUtils';
import { tokens } from '@/theme/tokens';
import { ActivityDetailsChat } from '@modules/comments';

const MapComponent = dynamic(() => import('@/ui/MapComponent'), {
  ssr: false,
  loading: () => <Skeleton variant="rounded" height={320} sx={{ bgcolor: tokens.surface2 }} />,
});

interface Props {
  activityId: string;
  initialActivity?: Activity | null;
}

export default function ActivityDetailsClient({ activityId, initialActivity }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currentUser, isLoggedIn } = useAccount();
  const [mapOpen, setMapOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [checkInCode, setCheckInCode] = useState('');
  const [lastCheckedIn, setLastCheckedIn] = useState<CheckInTicketResult | null>(null);
  const checkoutKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    checkoutKeyRef.current = null;
  }, [activityId]);

  const { data: activity, isLoading, isError } = useQuery({
    queryKey: ['activities', activityId],
    queryFn: () => activitiesApi.details(activityId),
    initialData: initialActivity ?? undefined,
    initialDataUpdatedAt: 0,
  });

  const attendMutation = useMutation({
    mutationFn: () => activitiesApi.attend(activityId),
    onSuccess: async () => {
      if (currentUser) {
        queryClient.setQueryData<Activity | undefined>(['activities', activityId], (prev) => {
          if (!prev) return prev;
          if (prev.hostUsername === currentUser.username) {
            return { ...prev, isCancelled: !prev.isCancelled };
          }
          const alreadyGoing = prev.attendees.some((a) => a.username === currentUser.username);
          if (alreadyGoing) {
            return {
              ...prev,
              attendees: prev.attendees.filter((a) => a.username !== currentUser.username),
            };
          }
          const isFull = Boolean(prev.maxCapacity && prev.attendees.length >= prev.maxCapacity);
          if (isFull) {
            const nextWaitlisted = !prev.isWaitlisted;
            return {
              ...prev,
              isWaitlisted: nextWaitlisted,
              waitlistCount: Math.max(0, (prev.waitlistCount ?? 0) + (nextWaitlisted ? 1 : -1)),
            };
          }
          return {
            ...prev,
            attendees: [
              ...prev.attendees,
              {
                username: currentUser.username,
                displayName: currentUser.displayName,
                image: currentUser.image ?? null,
                isHost: false,
                following: false,
                followersCount: 0,
                followingCount: 0,
              },
            ],
          };
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['activities', activityId], refetchType: 'active' });
      await queryClient.invalidateQueries({ queryKey: ['activities'] });
      router.refresh();
      toast.success('Updated event status!');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => activitiesApi.delete(activityId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      toast.success('Activity deleted.');
      router.push('/activities');
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: () => {
      if (!checkoutKeyRef.current) {
        checkoutKeyRef.current = crypto.randomUUID();
      }
      return paymentsApi.checkout(activityId, checkoutKeyRef.current);
    },
    onSuccess: (session) => {
      const url = session.checkoutUrl;
      if (url.startsWith('/') || url.startsWith('https://')) {
        window.location.href = url;
      } else {
        toast.error('Invalid checkout redirect URL.');
      }
    },
  });

  const checkInMutation = useMutation({
    mutationFn: (code: string) => paymentsApi.checkIn(code.trim()),
    onSuccess: (res) => {
      setLastCheckedIn(res);
      setCheckInCode('');
      toast.success(`Checked in ${res.attendeeDisplayName}!`);
    },
  });

  if (isLoading) {
    return <Skeleton variant="rounded" height={420} sx={{ borderRadius: '16px', bgcolor: tokens.surface }} />;
  }

  if (isError || !activity) {
    return (
      <Paper sx={{ p: 5, textAlign: 'center', borderRadius: '16px' }}>
        <Typography variant="h6" fontWeight={700} gutterBottom>
          Activity not found
        </Typography>
        <Button component={Link} href="/activities" variant="outlined">
          Back to Activities
        </Button>
      </Paper>
    );
  }

  const isHost = Boolean(currentUser && activity.hostUsername === currentUser.username);
  const isAdmin = Boolean(currentUser?.roles?.includes('Admin'));
  const isGoing = Boolean(
    currentUser && activity.attendees.some((a) => a.username === currentUser.username)
  );
  const coverSrc = getCategoryImage(activity.category, activity.image);
  const priceLabel = formatActivityPrice(activity.price, activity.currency);
  const availability = getAvailabilityInfo(activity);

  return (
    <Grid container spacing={3}>
      {/* Left 8 Columns: Header + Info + Live SignalR Chat */}
      <Grid size={{ xs: 12, md: 8 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {/* Neil-style ActivityDetailsHeader */}
          <Card sx={{ position: 'relative', overflow: 'hidden', borderRadius: '16px' }}>
            {activity.isCancelled && (
              <Chip
                label="Cancelled"
                sx={{
                  position: 'absolute',
                  top: 16,
                  left: 16,
                  zIndex: 3,
                  bgcolor: tokens.accent,
                  color: '#FFFFFF',
                  fontWeight: 700,
                }}
              />
            )}

            <Box sx={{ position: 'relative', height: 320, width: '100%' }}>
              <Image
                src={coverSrc}
                alt={activity.title}
                fill
                priority
                sizes="(max-width: 900px) 100vw, 66vw"
                unoptimized={coverSrc.startsWith('/api/proxy/') || coverSrc.startsWith('data:')}
                style={{ objectFit: 'cover' }}
              />
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  background: `linear-gradient(to top, rgba(10, 14, 26, 0.96) 0%, rgba(10, 14, 26, 0.78) 52%, rgba(10, 14, 26, 0.28) 100%)`,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 2,
                  p: 3,
                }}
              >
                <Box>
                  <Typography
                    variant="h4"
                    fontWeight={800}
                    sx={{ color: '#FFFFFF', textShadow: '0 2px 10px rgba(0, 0, 0, 0.7)' }}
                  >
                    {activity.title}
                  </Typography>
                  <Typography
                    variant="subtitle1"
                    sx={{ color: '#E2E8F0', fontWeight: 500, textShadow: '0 1px 6px rgba(0, 0, 0, 0.8)' }}
                  >
                    {mounted ? formatLocalDateTime(activity.date) : formatUtcDateTime(activity.date)}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ color: '#CBD5E1', textShadow: '0 1px 6px rgba(0, 0, 0, 0.8)' }}
                  >
                    Hosted by{' '}
                    {activity.hostUsername ? (
                      <Box
                        component={Link}
                        href={`/profiles/${encodeURIComponent(activity.hostUsername)}`}
                        sx={{ color: '#7DD3FC', fontWeight: 700, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                      >
                        {activity.hostDisplayName || activity.hostUsername}
                      </Box>
                    ) : (
                      <Box component="span" sx={{ color: '#7DD3FC', fontWeight: 700 }}>
                        {activity.hostDisplayName || 'Organizer'}
                      </Box>
                    )}
                  </Typography>
                  {activity.tags?.length > 0 && (
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mt: 1.2 }}>
                      {activity.tags.map((tag) => (
                        <Chip
                          key={tag}
                          label={`#${tag}`}
                          size="small"
                          sx={{
                            height: 24,
                            fontSize: '0.72rem',
                            bgcolor: 'rgba(19, 26, 45, 0.85)',
                            color: tokens.primaryLight,
                            border: `1px solid ${tokens.border}`,
                          }}
                        />
                      ))}
                    </Box>
                  )}
                </Box>

                {isLoggedIn && (
                  <Box sx={{ display: 'flex', gap: 1.5 }}>
                    {isHost ? (
                      <>
                        <Button
                          variant="contained"
                          color={activity.isCancelled ? 'info' : 'secondary'}
                          disabled={attendMutation.isPending}
                          onClick={() => attendMutation.mutate()}
                        >
                          {activity.isCancelled ? 'Re-activate Activity' : 'Cancel Activity'}
                        </Button>
                        <Button
                          component={Link}
                          href={`/manage/${activity.id}`}
                          variant="contained"
                          color="primary"
                          disabled={activity.isCancelled}
                        >
                          Manage Event
                        </Button>
                        <Button
                          variant="outlined"
                          color="secondary"
                          onClick={() => setDeleteDialogOpen(true)}
                        >
                          Delete
                        </Button>
                      </>
                    ) : activity.price && activity.price > 0 && !isGoing ? (
                      <Button
                        variant="contained"
                        color="primary"
                        disabled={checkoutMutation.isPending || activity.isCancelled || availability.isFull}
                        onClick={() => checkoutMutation.mutate()}
                      >
                        {availability.isFull
                          ? 'Sold Out'
                          : checkoutMutation.isPending
                            ? 'Redirecting to Checkout...'
                            : `Buy Ticket (${priceLabel})`}
                      </Button>
                    ) : (
                      <Button
                        variant="contained"
                        color={isGoing ? 'secondary' : 'primary'}
                        disabled={attendMutation.isPending || activity.isCancelled}
                        onClick={() => attendMutation.mutate()}
                      >
                        {isGoing
                          ? 'Cancel Attendance'
                          : activity.isWaitlisted
                            ? 'Leave Waitlist'
                            : availability.isFull
                              ? 'Join Waitlist'
                              : 'Join Free Event'}
                      </Button>
                    )}
                  </Box>
                )}
                {!isLoggedIn && !activity.isCancelled && (
                  <Box sx={{ display: 'flex', gap: 1.5 }}>
                    <Button component={Link} href="/login" variant="contained" color="primary">
                      {activity.price && activity.price > 0
                        ? `Sign in to Buy Ticket (${priceLabel})`
                        : 'Sign in to Join Free Event'}
                    </Button>
                  </Box>
                )}
              </Box>
            </Box>
          </Card>

          {/* Neil-style ActivityDetailsInfo + Dynamic Map */}
          <Paper sx={{ borderRadius: '16px', overflow: 'hidden' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2.5 }}>
              <InfoIcon sx={{ color: tokens.primaryLight }} />
              <Typography variant="body1">{activity.description}</Typography>
            </Box>
            <Divider />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2.5 }}>
              <CalendarTodayIcon sx={{ color: tokens.teal }} />
              <Typography variant="body1">
                {mounted ? formatLocalDateTime(activity.date) : formatUtcDateTime(activity.date)}
              </Typography>
            </Box>
            <Divider />
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                p: 2.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <PlaceIcon sx={{ color: tokens.accent }} />
                <Typography variant="body1">
                  {activity.venue}, {activity.city}
                </Typography>
              </Box>
              <Button variant="outlined" size="small" onClick={() => setMapOpen((v) => !v)}>
                {mapOpen ? 'Hide Map' : 'Show Map'}
              </Button>
            </Box>
            {mapOpen && (
              <Box sx={{ height: 320, px: 2.5, pb: 2.5 }}>
                <MapComponent
                  position={[activity.latitude || 30.0444, activity.longitude || 31.2357]}
                  venue={activity.venue}
                />
              </Box>
            )}
          </Paper>

          {/* Neil-style Live SignalR Chat */}
          <ActivityDetailsChat activityId={activity.id} hostUsername={activity.hostUsername} />
        </Box>
      </Grid>

      {/* Right 4 Columns: Neil-style ActivityDetailsSidebar */}
      <Grid size={{ xs: 12, md: 4 }}>
        <Paper sx={{ borderRadius: '16px', overflow: 'hidden', position: 'sticky', top: 92 }}>
          <Box
            sx={{
              textAlign: 'center',
              py: 1.8,
              px: 2,
              background: `linear-gradient(135deg, ${tokens.primary}, ${tokens.teal})`,
            }}
          >
            <Typography variant="subtitle1" fontWeight={700} color="#FFFFFF">
              {activity.attendees.length}{' '}
              {activity.attendees.length === 1 ? 'person' : 'people'} going
            </Typography>
            {activity.maxCapacity && (
              <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.9)', fontWeight: 600 }}>
                {availability.label} (Capacity: {activity.maxCapacity})
              </Typography>
            )}
          </Box>

          <List sx={{ p: 1.5 }}>
            {activity.attendees.map((attendee) => (
              <ListItem
                key={attendee.username}
                component={Link}
                href={`/profiles/${attendee.username}`}
                sx={{
                  borderRadius: '12px',
                  textDecoration: 'none',
                  color: tokens.textPrimary,
                  '&:hover': { bgcolor: tokens.surface2 },
                }}
                secondaryAction={
                  attendee.isHost ? (
                    <Chip
                      label="Host"
                      size="small"
                      sx={{
                        bgcolor: `${tokens.primary}22`,
                        color: tokens.primaryLight,
                        border: `1px solid ${tokens.primary}55`,
                      }}
                    />
                  ) : null
                }
              >
                <ListItemAvatar>
                  <UserAvatar
                    src={attendee.image}
                    name={attendee.displayName}
                    sx={{
                      width: 48,
                      height: 48,
                      border: `2px solid ${attendee.following ? tokens.teal : tokens.border}`,
                    }}
                  />
                </ListItemAvatar>
                <ListItemText
                  primary={<Typography fontWeight={700}>{attendee.displayName}</Typography>}
                  secondary={
                    attendee.following ? (
                      <Typography variant="caption" sx={{ color: tokens.teal, fontWeight: 600 }}>
                        Following
                      </Typography>
                    ) : null
                  }
                />
              </ListItem>
            ))}
          </List>
        </Paper>

        {(isHost || isAdmin) && (activity.price ?? 0) > 0 && (
          <Paper sx={{ borderRadius: '16px', p: 2.5, mt: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TicketIcon sx={{ color: tokens.primaryLight, fontSize: 20 }} />
              <Typography variant="subtitle1" fontWeight={700}>
                Attendee Ticket Check-In
              </Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              Enter the attendee&apos;s check-in code from their My Tickets pass.
            </Typography>
            <TextField
              size="small"
              fullWidth
              label="Check-In Code"
              placeholder="e.g. DM-XXXX-XXXX"
              value={checkInCode}
              onChange={(e) => setCheckInCode(e.target.value)}
            />
            <Button
              variant="contained"
              disabled={!checkInCode.trim() || checkInMutation.isPending}
              onClick={() => checkInMutation.mutate(checkInCode)}
            >
              {checkInMutation.isPending ? 'Verifying...' : 'Verify & Check In'}
            </Button>
            {lastCheckedIn && (
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: '10px',
                  bgcolor: `${tokens.teal}1a`,
                  border: `1px solid ${tokens.teal}44`,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <CheckCircleIcon sx={{ color: tokens.teal, fontSize: 20 }} />
                <Typography variant="caption" color={tokens.teal} fontWeight={700}>
                  {lastCheckedIn.attendeeDisplayName} checked in ({lastCheckedIn.checkInCode})
                </Typography>
              </Box>
            )}
          </Paper>
        )}
      </Grid>

      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Activity</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to permanently delete &ldquo;{activity.title}&rdquo;? This cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            color="secondary"
            variant="contained"
            disabled={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Grid>
  );
}

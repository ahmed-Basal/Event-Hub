'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Chip, Container, Grid, Skeleton, Typography } from '@mui/material';
import {
  Add as AddIcon,
  ArrowForward as ArrowForwardIcon,
  EventAvailable as EventAvailableIcon,
  Groups as GroupsIcon,
  Terminal as TerminalIcon,
} from '@mui/icons-material';
import { activitiesApi, ActivityCard, type Activity } from '@modules/activities';
import { tokens } from '@/theme/tokens';
import { useAccount } from '@modules/identity';
import FeaturedEventCard from './FeaturedEventCard';

interface HomeClientProps {
  activities: Activity[];
}

export default function HomeClient({ activities: initialActivities }: HomeClientProps) {
  const { currentUser } = useAccount();
  const canHost = Boolean(
    currentUser?.roles?.includes('Admin') || currentUser?.roles?.includes('Organizer')
  );
  const { data: activities = [], isLoading } = useQuery({
    queryKey: ['home-activities'],
    queryFn: async () => {
      const res = await activitiesApi.list({ pageNumber: 1, pageSize: 6, sortBy: 'hot' });
      return res?.data ?? [];
    },
    initialData: initialActivities.length > 0 ? initialActivities : undefined,
    staleTime: 30_000,
    retry: 2,
  });

  const featuredActivity =
    activities.find((a) => !a.isCancelled) ??
    activities[0];
  const upcomingActivities = activities.slice(0, 6);

  return (
    <Box sx={{ bgcolor: tokens.bg, color: tokens.textPrimary, display: 'flex', flexDirection: 'column' }}>
      {/* Hero Section — Centered & Responsive DevMeet Egypt Design */}
      <Box
        sx={{
          position: 'relative',
          width: '100%',
          minHeight: { xs: 'auto', lg: 560 },
          display: 'flex',
          alignItems: 'center',
          overflow: 'hidden',
          py: { xs: 5, md: 6.5, lg: 7 },
        }}
      >
        {/* Dynamic Background Mesh & Electric Blue + Teal Spotlights */}
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background: `
              radial-gradient(circle 900px at 15% 20%, rgba(14, 165, 233, 0.16) 0%, transparent 60%),
              radial-gradient(circle 700px at 85% 70%, rgba(20, 184, 166, 0.14) 0%, transparent 55%)
            `,
            pointerEvents: 'none',
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `
              linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px)
            `,
            backgroundSize: '50px 50px',
            pointerEvents: 'none',
          }}
        />

        <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 1 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                lg: featuredActivity || isLoading ? 'minmax(0, 1.15fr) minmax(340px, 420px)' : '1fr',
              },
              alignItems: 'center',
              gap: { xs: 5, lg: 6 },
            }}
          >
            {/* Left Column */}
            <Box sx={{ maxWidth: { lg: 620 } }}>
              <Box sx={{ display: 'inline-flex', alignItems: 'center', mb: 2.5 }}>
                <Chip
                  icon={
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        bgcolor: tokens.teal,
                        boxShadow: `0 0 10px ${tokens.teal}`,
                        ml: '10px !important',
                        mr: '-4px !important',
                      }}
                    />
                  }
                  label="DEVMEET EGYPT • لمة مبرمجين"
                  sx={{
                    bgcolor: `${tokens.primary}1a`,
                    border: `1px solid ${tokens.primary}44`,
                    color: tokens.primaryLight,
                    fontWeight: 700,
                    fontSize: { xs: '0.72rem', sm: '0.78rem' },
                    letterSpacing: '0.06em',
                    borderRadius: '9999px',
                    py: 0.5,
                    px: 0.75,
                    backdropFilter: 'blur(10px)',
                  }}
                />
              </Box>

              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '2.1rem', sm: '2.75rem', md: '3.25rem', lg: '3.5rem' },
                  fontWeight: 900,
                  lineHeight: 1.12,
                  letterSpacing: '-0.03em',
                  color: '#ffffff',
                  mb: 2,
                }}
              >
                Where Egypt&apos;s Top Engineers{' '}
                <Box
                  component="span"
                  sx={{
                    background: `linear-gradient(135deg, ${tokens.primaryLight}, ${tokens.teal})`,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  Gather &amp; Build.
                </Box>
              </Typography>

              <Typography
                variant="body1"
                sx={{
                  color: tokens.textSecondary,
                  fontWeight: 400,
                  fontSize: { xs: '0.98rem', md: '1.08rem' },
                  lineHeight: 1.65,
                  mb: 3.5,
                  maxWidth: 540,
                }}
              >
                Discover high-signal tech meetups, workshops, and developer conferences across Cairo, Alexandria, and beyond — with live event chat and instant real-time alerts.
              </Typography>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.75, mb: 4 }}>
                <Button
                  component={Link}
                  href="/activities"
                  variant="contained"
                  size="medium"
                  endIcon={<ArrowForwardIcon />}
                  sx={{ px: 3, py: 1.15, borderRadius: '9999px', fontSize: '0.92rem' }}
                >
                  Explore Meetups
                </Button>
                {canHost && (
                  <Button
                    component={Link}
                    href="/createActivity"
                    variant="outlined"
                    size="medium"
                    startIcon={<AddIcon />}
                    sx={{ px: 2.8, py: 1.15, borderRadius: '9999px', fontSize: '0.92rem' }}
                  >
                    Host an Event
                  </Button>
                )}
              </Box>

              {/* Stats Strip */}
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 2.5, sm: 4 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                  <GroupsIcon sx={{ color: tokens.primaryLight }} />
                  <Box>
                    <Typography variant="subtitle1" fontWeight={800}>2,500+</Typography>
                    <Typography variant="caption" color="text.secondary">Engineers</Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                  <EventAvailableIcon sx={{ color: tokens.teal }} />
                  <Box>
                    <Typography variant="subtitle1" fontWeight={800}>{activities.length || 12}+</Typography>
                    <Typography variant="caption" color="text.secondary">Active Meetups</Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                  <TerminalIcon sx={{ color: tokens.primary }} />
                  <Box>
                    <Typography variant="subtitle1" fontWeight={800}>Live</Typography>
                    <Typography variant="caption" color="text.secondary">Event Chat &amp; Alerts</Typography>
                  </Box>
                </Box>
              </Box>
            </Box>

            {/* Right Column: Featured Event Spotlight Ticket */}
            {featuredActivity ? (
              <Box sx={{ width: '100%', display: 'flex', justifyContent: { xs: 'center', lg: 'flex-end' } }}>
                <FeaturedEventCard activity={featuredActivity} />
              </Box>
            ) : isLoading ? (
              <Box sx={{ width: '100%', display: 'flex', justifyContent: { xs: 'center', lg: 'flex-end' } }}>
                <Skeleton
                  variant="rounded"
                  width={380}
                  height={420}
                  sx={{ borderRadius: '20px', bgcolor: tokens.surface2 }}
                />
              </Box>
            ) : null}
          </Box>
        </Container>
      </Box>

      {/* Upcoming Events Section */}
      {(upcomingActivities.length > 0 || isLoading) && (
        <Box sx={{ py: { xs: 5, md: 7 }, borderTop: `1px solid ${tokens.border}` }}>
          <Container maxWidth="lg">
            <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', mb: 4, flexWrap: 'wrap', gap: 2 }}>
              <Box>
                <Typography variant="overline" sx={{ color: tokens.accent, fontWeight: 800, letterSpacing: '0.12em' }}>
                  🔥 TRENDING BY HOT ALGORITHM
                </Typography>
                <Typography variant="h4" fontWeight={800} sx={{ fontSize: { xs: '1.5rem', md: '1.9rem' } }}>
                  Hottest Meetups on DevMeet Egypt
                </Typography>
              </Box>
              <Button
                component={Link}
                href="/activities"
                variant="outlined"
                endIcon={<ArrowForwardIcon />}
                sx={{ borderRadius: '9999px' }}
              >
                View All Events
              </Button>
            </Box>

            <Grid container spacing={3}>
              {upcomingActivities.length > 0
                ? upcomingActivities.map((act) => (
                    <Grid key={act.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                      <ActivityCard activity={act} currentUsername={currentUser?.username} />
                    </Grid>
                  ))
                : [0, 1, 2].map((i) => (
                    <Grid key={i} size={{ xs: 12, sm: 6, lg: 4 }}>
                      <Skeleton
                        variant="rounded"
                        height={340}
                        sx={{ borderRadius: '18px', bgcolor: tokens.surface2 }}
                      />
                    </Grid>
                  ))}
            </Grid>
          </Container>
        </Box>
      )}
    </Box>
  );
}

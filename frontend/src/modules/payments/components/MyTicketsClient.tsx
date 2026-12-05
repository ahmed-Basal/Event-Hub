'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Grid,
  IconButton,
  Paper,
  Skeleton,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  ConfirmationNumber as TicketIcon,
  ContentCopy as CopyIcon,
} from '@mui/icons-material';
import { toast } from 'react-toastify';
import { formatActivityPrice } from '@modules/activities';
import { paymentsApi, type MyOrderDto } from '@modules/payments';
import { formatUtcDateTime } from '@/core/utils/dateUtils';
import { tokens } from '@/theme/tokens';

function statusColor(status: string) {
  switch (status.toLowerCase()) {
    case 'paid':
      return { bg: `${tokens.teal}22`, color: tokens.teal, border: `${tokens.teal}55` };
    case 'pending':
      return { bg: `${tokens.gold}22`, color: tokens.gold, border: `${tokens.gold}55` };
    default:
      return { bg: `${tokens.accent}22`, color: tokens.accent, border: `${tokens.accent}55` };
  }
}

export default function MyTicketsClient() {
  const { data: orders = [], isLoading, isError } = useQuery<MyOrderDto[]>({
    queryKey: ['payments', 'my-orders'],
    queryFn: paymentsApi.getMyOrders,
  });

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Check-in code copied!');
    } catch {
      toast.info(`Check-in code: ${code}`);
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="rounded" height={88} sx={{ borderRadius: '18px', bgcolor: tokens.surface }} />
        <Skeleton variant="rounded" height={200} sx={{ borderRadius: '18px', bgcolor: tokens.surface }} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Paper sx={{ p: 5, textAlign: 'center', borderRadius: '18px' }}>
        <Typography variant="h6" fontWeight={700} color={tokens.accent} gutterBottom>
          Unable to load your tickets
        </Typography>
        <Button component={Link} href="/activities" variant="outlined">
          Browse Meetups
        </Button>
      </Paper>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Paper sx={{ p: 3, borderRadius: '18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <TicketIcon sx={{ fontSize: 36, color: tokens.primaryLight }} />
          <Box>
            <Typography variant="h5" fontWeight={800}>
              My Tickets
            </Typography>
            <Typography variant="body2" color="text.secondary">
              View your purchased event passes and check-in codes.
            </Typography>
          </Box>
        </Box>
        <Button component={Link} href="/activities" variant="outlined">
          Explore Meetups
        </Button>
      </Paper>

      {orders.length === 0 ? (
        <Paper sx={{ p: 5, textAlign: 'center', borderRadius: '18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <TicketIcon sx={{ fontSize: 54, color: tokens.textMuted }} />
          <Typography variant="h6" fontWeight={700}>
            No tickets yet
          </Typography>
          <Typography variant="body2" color="text.secondary" maxWidth={420}>
            When you book a paid meetup or workshop, your pass and check-in code will appear here.
          </Typography>
          <Button component={Link} href="/activities" variant="contained">
            Explore Meetups
          </Button>
        </Paper>
      ) : (
        <Grid container spacing={2.5}>
          {orders.map((order) => {
            const badge = statusColor(order.status);
            return (
              <Grid key={order.id} size={{ xs: 12, md: 6 }}>
                <Paper
                  sx={{
                    p: 3,
                    borderRadius: '18px',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 2,
                  }}
                >
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
                      <Typography
                        component={Link}
                        href={`/activities/${order.activityId}`}
                        variant="h6"
                        fontWeight={800}
                        sx={{ color: tokens.textPrimary, textDecoration: 'none', '&:hover': { color: tokens.primaryLight } }}
                      >
                        {order.activityTitle}
                      </Typography>
                      <Chip
                        label={order.status}
                        size="small"
                        sx={{
                          bgcolor: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                          fontWeight: 700,
                        }}
                      />
                    </Box>

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, color: tokens.textSecondary }}>
                      <Typography variant="body2">
                        Amount: <strong>{formatActivityPrice(order.amount, order.currency)}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Booked: {formatUtcDateTime(order.paidAt || order.createdAt, 'dd MMM yyyy')}
                      </Typography>
                    </Box>
                  </Box>

                  {order.checkInCode && (
                    <Box
                      sx={{
                        p: 1.75,
                        borderRadius: '12px',
                        bgcolor: tokens.surface2,
                        border: `1px dashed ${tokens.borderHover}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                      }}
                    >
                      <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                          CHECK-IN CODE
                        </Typography>
                        <Typography variant="subtitle1" fontWeight={800} letterSpacing="0.08em" color={tokens.primaryLight}>
                          {order.checkInCode}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {order.checkedInAtUtc && (
                          <Chip
                            size="small"
                            icon={<CheckCircleIcon sx={{ fontSize: 16 }} />}
                            label="Checked In"
                            sx={{ bgcolor: `${tokens.teal}22`, color: tokens.teal, fontWeight: 700 }}
                          />
                        )}
                        <Tooltip title="Copy code">
                          <IconButton size="small" onClick={() => handleCopy(order.checkInCode!)}>
                            <CopyIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </Box>
                  )}
                </Paper>
              </Grid>
            );
          })}
        </Grid>
      )}
    </Box>
  );
}

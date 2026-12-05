'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Avatar,
  Badge,
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Popover,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Alarm as AlarmIcon,
  AutoAwesome as AutoAwesomeIcon,
  Campaign as CampaignIcon,
  ChatBubbleOutline as ChatIcon,
  ConfirmationNumber as TicketIcon,
  GroupAdd as GroupAddIcon,
  Notifications as NotificationsIcon,
  PersonAddAlt as PersonAddIcon,
} from '@mui/icons-material';
import { formatDistanceToNow } from 'date-fns';
import { tokens } from '@/theme/tokens';
import { useNotifications } from '../hooks/useNotifications';

function getNotificationBadge(type: string) {
  switch (type) {
    case 'System':
      return { icon: <AutoAwesomeIcon sx={{ fontSize: 18 }} />, color: tokens.primaryLight, bg: `${tokens.primary}26` };
    case 'ActivityReminder':
      return { icon: <AlarmIcon sx={{ fontSize: 18 }} />, color: tokens.gold, bg: `${tokens.gold}24` };
    case 'TicketPurchased':
    case 'TicketRefunded':
      return { icon: <TicketIcon sx={{ fontSize: 18 }} />, color: tokens.teal, bg: `${tokens.teal}24` };
    case 'NewComment':
      return { icon: <ChatIcon sx={{ fontSize: 18 }} />, color: tokens.primaryLight, bg: `${tokens.primary}22` };
    case 'NewFollower':
      return { icon: <PersonAddIcon sx={{ fontSize: 18 }} />, color: tokens.teal, bg: `${tokens.teal}22` };
    case 'ActivityCancelled':
    case 'ActivityReactivated':
    case 'ActivityUpdated':
      return { icon: <CampaignIcon sx={{ fontSize: 18 }} />, color: tokens.accent, bg: `${tokens.accent}22` };
    default:
      return { icon: <GroupAddIcon sx={{ fontSize: 18 }} />, color: tokens.primaryLight, bg: `${tokens.primary}22` };
  }
}

export default function NotificationBell() {
  const router = useRouter();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const { notifications, unreadCount, isLoading, markAllRead } = useNotifications(true);

  const open = Boolean(anchorEl);

  const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
    if (unreadCount > 0 && !markAllRead.isPending) {
      markAllRead.mutate();
    }
  };

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          aria-label="Notifications"
          onClick={handleOpen}
          sx={{
            color: tokens.textPrimary,
            bgcolor: open ? `${tokens.primary}22` : 'transparent',
            border: `1px solid ${open ? tokens.borderHover : 'transparent'}`,
          }}
        >
          <Badge
            badgeContent={unreadCount}
            color="secondary"
            max={99}
            sx={{
              '& .MuiBadge-badge': {
                bgcolor: tokens.accent,
                color: '#FFFFFF',
                fontWeight: 700,
              },
            }}
          >
            <NotificationsIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: 360,
              maxWidth: '92vw',
              mt: 1,
              borderRadius: '16px',
              bgcolor: tokens.surface,
              border: `1px solid ${tokens.border}`,
              boxShadow: tokens.shadowDropdown,
              overflow: 'hidden',
            },
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 2,
            py: 1.5,
            bgcolor: tokens.surface2,
          }}
        >
          <Typography variant="subtitle1" fontWeight={700}>
            Notifications
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {notifications.length > 0 ? `${notifications.length} recent` : 'Up to date'}
          </Typography>
        </Box>
        <Divider />

        <List sx={{ maxHeight: 380, overflowY: 'auto', p: 0 }}>
          {isLoading ? (
            <Box sx={{ py: 5, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                Loading notifications...
              </Typography>
            </Box>
          ) : notifications.length === 0 ? (
            <Box sx={{ py: 5, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                You&apos;re all caught up!
              </Typography>
            </Box>
          ) : (
            notifications.map((item) => {
              const badge = getNotificationBadge(item.type);
              return (
                <ListItemButton
                  key={item.id}
                  onClick={() => {
                    setAnchorEl(null);
                    if (item.targetUrl) router.push(item.targetUrl);
                  }}
                  sx={{
                    alignItems: 'flex-start',
                    gap: 1.5,
                    py: 1.5,
                    px: 2,
                    borderBottom: `1px solid ${tokens.border}`,
                    '&:hover': { bgcolor: tokens.surface2 },
                  }}
                >
                  {item.actorImage ? (
                    <Avatar
                      src={item.actorImage}
                      alt={item.actorDisplayName || 'User'}
                      sx={{ width: 36, height: 36, mt: 0.3, border: `1px solid ${tokens.border}` }}
                    />
                  ) : (
                    <Avatar
                      sx={{
                        width: 36,
                        height: 36,
                        mt: 0.3,
                        bgcolor: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.color}44`,
                      }}
                    >
                      {badge.icon}
                    </Avatar>
                  )}
                  <ListItemText
                    primary={
                      <Typography variant="body2" sx={{ color: tokens.textPrimary, lineHeight: 1.4 }}>
                        {item.message}
                      </Typography>
                    }
                    secondary={
                      <Typography variant="caption" sx={{ color: tokens.textMuted }}>
                        {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                      </Typography>
                    }
                  />
                </ListItemButton>
              );
            })
          )}
        </List>
      </Popover>
    </>
  );
}

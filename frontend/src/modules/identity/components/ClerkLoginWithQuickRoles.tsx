'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SignIn, useClerk, useSignIn, useUser } from '@clerk/nextjs';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AdminPanelSettings as AdminIcon,
  Bolt as BoltIcon,
  ContentCopy as CopyIcon,
  EventNote as OrganizerIcon,
  Person as UserIcon,
  VerifiedUser as ModeratorIcon,
} from '@mui/icons-material';
import { toast } from 'react-toastify';
import { devMeetClerkAppearance } from '@/theme/clerkAppearance';
import { tokens } from '@/theme/tokens';

const DEMO_PASSWORD = 'DevMeetEgypt@2026!';

interface DemoRoleAccount {
  role: string;
  email: string;
  username: string;
  password: string;
  description: string;
  accent: string;
}

const DEMO_ROLE_ACCOUNTS: readonly DemoRoleAccount[] = [
  {
    role: 'Admin',
    email: 'admin.demo@devmeet-egypt.com',
    username: 'demo_admin',
    password: DEMO_PASSWORD,
    description: 'Full Admin Control Center, KPIs, Refunds, RBAC & Moderation',
    accent: '#F43F5E',
  },
  {
    role: 'Organizer',
    email: 'organizer.demo@devmeet-egypt.com',
    username: 'demo_organizer',
    password: DEMO_PASSWORD,
    description: 'Create & manage events, cover photos, and ticket check-in',
    accent: '#0EA5E9',
  },
  {
    role: 'Moderator',
    email: 'moderator.demo@devmeet-egypt.com',
    username: 'demo_moderator',
    password: DEMO_PASSWORD,
    description: 'Community Q&A participation, RSVP & QR tickets',
    accent: '#F59E0B',
  },
  {
    role: 'Attendee',
    email: 'user.demo@devmeet-egypt.com',
    username: 'demo_user',
    password: DEMO_PASSWORD,
    description: 'Browse Egypt meetups, RSVP/waitlist, checkout & tickets',
    accent: '#14B8A6',
  },
];

function sanitizeClientReturnTo(raw: string | null | undefined, fallback = '/activities'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function extractClerkError(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const e = err as {
    longMessage?: string;
    message?: string;
    errors?: { longMessage?: string; message?: string }[];
  };
  return e.errors?.[0]?.longMessage ?? e.errors?.[0]?.message ?? e.longMessage ?? e.message ?? fallback;
}

function renderRoleIcon(role: string, color: string) {
  switch (role) {
    case 'Admin':
      return <AdminIcon sx={{ fontSize: 18, color }} />;
    case 'Organizer':
      return <OrganizerIcon sx={{ fontSize: 18, color }} />;
    case 'Moderator':
      return <ModeratorIcon sx={{ fontSize: 18, color }} />;
    default:
      return <UserIcon sx={{ fontSize: 18, color }} />;
  }
}

export default function ClerkLoginWithQuickRoles() {
  const searchParams = useSearchParams();
  const returnTo = sanitizeClientReturnTo(searchParams.get('returnTo'));

  const { signIn } = useSignIn();
  const clerk = useClerk();
  const { isSignedIn } = useUser();

  const [signingInRole, setSigningInRole] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`Copied ${label}`);
    } catch {
      toast.info(`${label}: ${value}`);
    }
  };

  const handleQuickRoleSignIn = async (account: DemoRoleAccount) => {
    if (!signIn) {
      setQuickError('Authentication service is still initializing. Please try again in a second.');
      return;
    }

    setQuickError(null);
    setSigningInRole(account.role);

    try {
      if (isSignedIn) {
        await clerk.signOut();
      }

      const { error: pwError } = await signIn.password({
        emailAddress: account.email,
        password: account.password,
      });

      if (pwError) {
        setQuickError(extractClerkError(pwError, `Could not sign in as ${account.role}.`));
        setSigningInRole(null);
        return;
      }

      if (signIn.status === 'complete') {
        const { error: finError } = await signIn.finalize({
          navigate: () => {
            window.location.assign(returnTo);
          },
        });

        if (finError) {
          setQuickError(extractClerkError(finError, 'Could not activate session.'));
          setSigningInRole(null);
        } else {
          toast.success(`Signed in as ${account.role}!`);
        }
      } else {
        setQuickError(`Additional verification required (${signIn.status ?? 'unknown'}).`);
        setSigningInRole(null);
      }
    } catch (err) {
      setQuickError(extractClerkError(err, `Failed to sign in as ${account.role}.`));
      setSigningInRole(null);
    }
  };

  return (
    <Box
      sx={{
        minHeight: 'calc(100vh - 140px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        px: 2,
        py: 5,
        background:
          'radial-gradient(circle at 50% 18%, rgba(14, 165, 233, 0.14) 0%, rgba(10, 14, 26, 0) 60%)',
      }}
    >
      <Box sx={{ textAlign: 'center', mb: 3.5 }}>
        <Box
          sx={{
            display: 'inline-block',
            px: 1.75,
            py: 0.75,
            borderRadius: 999,
            bgcolor: 'rgba(14, 165, 233, 0.12)',
            border: '1px solid rgba(14, 165, 233, 0.35)',
            color: '#38BDF8',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.06em',
            mb: 1.5,
          }}
        >
          DEVMEET EGYPT • لمة مبرمجين
        </Box>
        <Typography
          variant="h4"
          fontWeight={800}
          letterSpacing="-0.02em"
          sx={{ color: tokens.textPrimary }}
        >
          Welcome back, Engineer
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.75, color: tokens.textSecondary }}>
          Sign in normally or use 1-Click Quick Role Login below to explore any role instantly.
        </Typography>
      </Box>

      <Box
        sx={{
          width: '100%',
          maxWidth: 940,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'auto 1fr' },
          gap: 3,
          alignItems: 'start',
          justifyItems: 'center',
        }}
      >
        <SignIn
          appearance={devMeetClerkAppearance}
          routing="hash"
          signUpUrl="/register"
          forceRedirectUrl={returnTo}
          fallbackRedirectUrl={returnTo}
        />

        <Paper
          sx={{
            width: '100%',
            maxWidth: 460,
            p: 3,
            borderRadius: '18px',
            bgcolor: tokens.surface,
            border: `1px solid ${tokens.border}`,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
            <BoltIcon sx={{ color: tokens.gold, fontSize: 22 }} />
            <Typography variant="h6" fontWeight={800}>
              Quick Demo Role Login
            </Typography>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
            Pick any role to sign in with 1 click — email &amp; password are also shown if you prefer manual login.
          </Typography>

          {quickError && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: '12px' }}>
              {quickError}
            </Alert>
          )}

          <Stack spacing={1.5}>
            {DEMO_ROLE_ACCOUNTS.map((account) => {
              const isBusy = signingInRole === account.role;
              return (
                <Box
                  key={account.role}
                  sx={{
                    p: 1.75,
                    borderRadius: '14px',
                    bgcolor: tokens.surface2,
                    border: `1px solid ${tokens.border}`,
                    transition: 'border-color 0.2s ease',
                    '&:hover': { borderColor: `${account.accent}88` },
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      mb: 0.75,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {renderRoleIcon(account.role, account.accent)}
                      <Chip
                        label={account.role}
                        size="small"
                        sx={{
                          fontWeight: 700,
                          fontSize: '0.72rem',
                          bgcolor: `${account.accent}22`,
                          color: account.accent,
                          border: `1px solid ${account.accent}55`,
                        }}
                      />
                    </Box>

                    <Button
                      size="small"
                      variant="contained"
                      disabled={Boolean(signingInRole)}
                      onClick={() => handleQuickRoleSignIn(account)}
                      sx={{
                        minWidth: 112,
                        fontWeight: 700,
                        fontSize: '0.75rem',
                        textTransform: 'none',
                        borderRadius: '9px',
                        bgcolor: account.accent,
                        '&:hover': { bgcolor: account.accent, filter: 'brightness(1.1)' },
                      }}
                    >
                      {isBusy ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        `Login as ${account.role}`
                      )}
                    </Button>
                  </Box>

                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                    {account.description}
                  </Typography>

                  <Stack spacing={0.5}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 1.1,
                        py: 0.4,
                        borderRadius: '8px',
                        bgcolor: tokens.bg,
                        border: `1px solid ${tokens.border}`,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ fontFamily: 'monospace', fontSize: '0.72rem', color: tokens.textPrimary, overflowWrap: 'anywhere' }}
                      >
                        {account.email}
                      </Typography>
                      <Tooltip title="Copy email">
                        <IconButton
                          size="small"
                          aria-label={`Copy ${account.role} email`}
                          onClick={() => handleCopy(account.email, `${account.role} email`)}
                          sx={{ p: 0.4, color: tokens.textSecondary }}
                        >
                          <CopyIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                    </Box>

                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 1.1,
                        py: 0.4,
                        borderRadius: '8px',
                        bgcolor: tokens.bg,
                        border: `1px solid ${tokens.border}`,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ fontFamily: 'monospace', fontSize: '0.72rem', color: tokens.textSecondary }}
                      >
                        {account.password}
                      </Typography>
                      <Tooltip title="Copy password">
                        <IconButton
                          size="small"
                          aria-label={`Copy ${account.role} password`}
                          onClick={() => handleCopy(account.password, `${account.role} password`)}
                          sx={{ p: 0.4, color: tokens.textSecondary }}
                        >
                          <CopyIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </Paper>
      </Box>
    </Box>
  );
}

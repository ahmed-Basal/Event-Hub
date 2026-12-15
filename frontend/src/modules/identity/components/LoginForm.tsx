'use client';

import { useState } from 'react';
import Link from 'next/link';
import { sanitizeReturnTo } from '@/core/auth/bffSession';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import { Bolt as BoltIcon, LockOpen as LockOpenIcon } from '@mui/icons-material';
import { toast } from 'react-toastify';
import FormTextField from '@/ui/form/FormTextField';
import FormPasswordField from '@/ui/form/FormPasswordField';
import { tokens } from '@/theme/tokens';
import { extractAuthErrorMessage } from '../api/accountApi';
import { useAccount } from '../hooks/useAccount';
import { loginSchema, type LoginFormValues } from '../schemas/authSchemas';
import AuthCardLayout from './AuthCardLayout';

const CALLBACK_ERROR_MESSAGES: Record<string, string> = {
  invalid_callback: 'The SSO sign-in response was incomplete. Please try again.',
  state_mismatch: 'Your sign-in session expired or could not be verified. Please try again.',
  token_exchange_failed: 'Could not complete Keycloak authentication. Please try again.',
};

const QUICK_KEYCLOAK_ROLES = [
  { role: 'Admin', email: 'admin@test.com', password: 'Pa$$w0rd', accent: '#F43F5E' },
  { role: 'Organizer', email: 'sara@test.com', password: 'Pa$$w0rd', accent: '#0EA5E9' },
  { role: 'Attendee', email: 'bob@test.com', password: 'Pa$$w0rd', accent: '#14B8A6' },
] as const;

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAccount();

  const rawReturnTo = searchParams.get('returnTo');
  const returnTo = sanitizeReturnTo(rawReturnTo);
  const queryError = searchParams.get('error');

  const [serverError, setServerError] = useState<string | null>(
    queryError ? (CALLBACK_ERROR_MESSAGES[queryError] ?? 'Authentication failed. Please try again.') : null
  );

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login.mutateAsync(values);
      toast.success(`Welcome back, ${user.displayName}!`);
      router.push(returnTo);
    } catch (error) {
      setServerError(extractAuthErrorMessage(error, 'Invalid email/username or password.'));
    }
  };

  return (
    <AuthCardLayout
      title="Welcome back"
      subtitle="Sign in to manage your DevMeet profile, RSVP to events, and join discussions."
      icon={<LockOpenIcon sx={{ color: '#FFFFFF', fontSize: 25 }} />}
      footer={
        <Typography variant="body2" color="text.secondary">
          Don&apos;t have an account?{' '}
          <Typography
            component={Link}
            href="/register"
            variant="body2"
            fontWeight={700}
            sx={{
              color: tokens.primaryLight,
              textDecoration: 'none',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            Create one
          </Typography>
        </Typography>
      }
    >
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack spacing={2.2}>
          {serverError && (
            <Alert severity="error" sx={{ borderRadius: '12px' }}>
              {serverError}
            </Alert>
          )}

          <FormTextField
            name="email"
            control={control}
            label="Email or Username"
            placeholder="you@example.com or username"
            autoComplete="username"
            autoFocus
          />

          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 0.6 }}>
              <Typography
                component={Link}
                href="/forgot-password"
                variant="caption"
                fontWeight={600}
                sx={{
                  color: tokens.primaryLight,
                  textDecoration: 'none',
                  '&:hover': { textDecoration: 'underline' },
                }}
              >
                Forgot password?
              </Typography>
            </Box>
            <FormPasswordField
              name="password"
              control={control}
              label="Password"
              placeholder="Enter your password"
              autoComplete="current-password"
            />
          </Box>

          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={isSubmitting}
            sx={{
              py: 1.35,
              fontWeight: 700,
              background: `linear-gradient(135deg, ${tokens.primary}, ${tokens.teal})`,
              boxShadow: tokens.shadowPrimary,
              '&:hover': {
                background: `linear-gradient(135deg, ${tokens.primaryHover}, ${tokens.tealHover})`,
              },
            }}
          >
            {isSubmitting ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
          </Button>

          <Divider sx={{ borderColor: tokens.border }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: tokens.textSecondary }}>
              <BoltIcon sx={{ fontSize: 15, color: tokens.gold }} />
              <Typography variant="caption" fontWeight={700}>
                Quick Role Login
              </Typography>
            </Box>
          </Divider>

          <Stack spacing={1}>
            {QUICK_KEYCLOAK_ROLES.map((item) => (
              <Box
                key={item.role}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                  p: 1.1,
                  borderRadius: '10px',
                  bgcolor: tokens.surface2,
                  border: `1px solid ${tokens.border}`,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Chip
                    label={item.role}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      mb: 0.35,
                      bgcolor: `${item.accent}22`,
                      color: item.accent,
                      border: `1px solid ${item.accent}55`,
                    }}
                  />
                  <Typography
                    variant="caption"
                    display="block"
                    sx={{ fontFamily: 'monospace', fontSize: '0.7rem', color: tokens.textSecondary }}
                  >
                    {item.email} / {item.password}
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={isSubmitting}
                  onClick={() => {
                    setValue('email', item.email);
                    setValue('password', item.password);
                    void onSubmit({ email: item.email, password: item.password });
                  }}
                  sx={{ flexShrink: 0, fontSize: '0.72rem', textTransform: 'none', borderRadius: '8px' }}
                >
                  Login
                </Button>
              </Box>
            ))}
          </Stack>
        </Stack>
      </Box>
    </AuthCardLayout>
  );
}

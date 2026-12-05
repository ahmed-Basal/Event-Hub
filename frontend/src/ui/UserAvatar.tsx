'use client';

import type { ElementType } from 'react';
import { Avatar, type AvatarProps } from '@mui/material';
import { tokens } from '@/theme/tokens';

const AVATAR_GRADIENTS = [
  `linear-gradient(135deg, ${tokens.primary}, ${tokens.teal})`,
  `linear-gradient(135deg, #6366F1, ${tokens.primary})`,
  `linear-gradient(135deg, ${tokens.teal}, #10B981)`,
  `linear-gradient(135deg, #F59E0B, #EF4444)`,
  `linear-gradient(135deg, #EC4899, #8B5CF6)`,
];

function getInitials(name?: string | null): string {
  const cleaned = (name || 'U').trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function pickGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

interface UserAvatarProps extends Omit<AvatarProps, 'src'> {
  src?: string | null;
  name?: string | null;
  component?: ElementType;
  href?: string;
}

export default function UserAvatar({ src, name, sx, children, ...rest }: UserAvatarProps) {
  const hasRealSrc = Boolean(src && src.trim() && src !== '/images/user.png');
  const displayName = name || 'User';

  return (
    <Avatar
      {...rest}
      src={hasRealSrc ? src! : undefined}
      alt={displayName}
      sx={[
        !hasRealSrc
          ? {
              background: pickGradient(displayName),
              color: '#FFFFFF',
              fontWeight: 800,
              letterSpacing: '0.03em',
            }
          : {},
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {!hasRealSrc ? (children ?? getInitials(displayName)) : children}
    </Avatar>
  );
}

import { dark } from '@clerk/themes';
import type { ComponentProps } from 'react';
import type { ClerkProvider } from '@clerk/nextjs';

type ClerkAppearance = NonNullable<ComponentProps<typeof ClerkProvider>['appearance']>;

export const devMeetClerkAppearance: ClerkAppearance = {
  theme: dark,
  variables: {
    colorPrimary: '#0EA5E9',
    colorBackground: '#131A2D',
    colorInput: '#1C2640',
    colorInputForeground: '#FFFFFF',
    colorForeground: '#FFFFFF',
    colorMutedForeground: '#94A3B8',
    colorPrimaryForeground: '#FFFFFF',
    colorDanger: '#F43F5E',
    colorSuccess: '#14B8A6',
    colorNeutral: '#FFFFFF',
    borderRadius: '12px',
    fontFamily: 'var(--font-inter), Inter, -apple-system, BlinkMacSystemFont, sans-serif',
  },
  elements: {
    rootBox: {
      width: '100%',
      display: 'flex',
      justifyContent: 'center',
    },
    cardBox: {
      boxShadow: '0px 24px 56px -10px rgba(0, 0, 0, 0.65), 0px 0px 1px 1px rgba(14, 165, 233, 0.22)',
      borderRadius: '20px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      backgroundColor: '#131A2D',
    },
    card: {
      backgroundColor: '#131A2D',
      border: 'none',
      boxShadow: 'none',
    },
    headerTitle: {
      color: '#FFFFFF',
      fontWeight: 800,
      fontSize: '1.35rem',
      letterSpacing: '-0.02em',
    },
    headerSubtitle: {
      color: '#94A3B8',
    },
    socialButtonsBlockButton: {
      backgroundColor: '#1C2640',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      color: '#FFFFFF',
      borderRadius: '12px',
      '&:hover': {
        backgroundColor: '#253356',
        borderColor: 'rgba(14, 165, 233, 0.45)',
      },
    },
    socialButtonsBlockButtonText: {
      color: '#FFFFFF',
      fontWeight: 600,
    },
    dividerLine: {
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
    dividerText: {
      color: '#64748B',
    },
    formFieldLabel: {
      color: '#CBD5E1',
      fontWeight: 600,
    },
    formFieldInput: {
      backgroundColor: '#1C2640',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      color: '#FFFFFF',
      borderRadius: '10px',
      '&:focus': {
        borderColor: '#0EA5E9',
        boxShadow: '0 0 0 3px rgba(14, 165, 233, 0.2)',
      },
    },
    formButtonPrimary: {
      background: 'linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)',
      boxShadow: '0 8px 24px rgba(14, 165, 233, 0.35)',
      color: '#FFFFFF',
      fontWeight: 700,
      borderRadius: '12px',
      textTransform: 'none',
      '&:hover': {
        background: 'linear-gradient(135deg, #38BDF8 0%, #0EA5E9 100%)',
      },
    },
    footer: {
      background: '#0F1629',
      borderTop: '1px solid rgba(255, 255, 255, 0.08)',
    },
    footerActionText: {
      color: '#94A3B8',
    },
    footerActionLink: {
      color: '#38BDF8',
      fontWeight: 600,
      '&:hover': {
        color: '#7DD3FC',
      },
    },
    identityPreview: {
      backgroundColor: '#1C2640',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    },
    identityPreviewText: {
      color: '#FFFFFF',
    },
    identityPreviewEditButton: {
      color: '#38BDF8',
    },
    otpCodeFieldInput: {
      backgroundColor: '#1C2640',
      borderColor: 'rgba(255, 255, 255, 0.16)',
      color: '#FFFFFF',
    },
  },
};

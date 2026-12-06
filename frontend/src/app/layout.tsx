import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import { devMeetClerkAppearance } from '@/theme/clerkAppearance';
import './globals.css';
import AppProviders from '@/core/providers/AppProviders';
import AppShell from '@/layout/AppShell';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'DevMeet — Developer Events & Meetups',
    template: '%s | DevMeet',
  },
  description:
    'Discover tech meetups, workshops, and developer conferences across Egypt with live event chat and instant notifications.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const hasClerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const content = (
    <AppProviders>
      <AppShell>{children}</AppShell>
    </AppProviders>
  );

  return (
    <html lang="en" className={inter.variable}>
      <body>
        {hasClerk ? (
          <ClerkProvider
            appearance={devMeetClerkAppearance}
            localization={{
              signIn: { start: { title: 'Sign in to DevMeet Egypt' } },
              signUp: { start: { title: 'Create your DevMeet account' } },
            }}
          >
            {content}
          </ClerkProvider>
        ) : (
          content
        )}
      </body>
    </html>
  );
}

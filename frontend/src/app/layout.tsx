import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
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
    'Discover tech meetups, connect with developers, chat live via SignalR, and get instant SSE notifications.',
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
      <body>{hasClerk ? <ClerkProvider>{content}</ClerkProvider> : content}</body>
    </html>
  );
}

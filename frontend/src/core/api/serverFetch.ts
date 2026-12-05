import { cookies } from 'next/headers';
import { auth } from '@clerk/nextjs/server';
import type { ApiResponse } from '@/core/api/types';
import {
  type BffSessionData,
  decryptPayload,
  getInternalApiUrl,
  SESSION_COOKIE_NAME,
} from '@/core/auth/bffSession';

/**
 * Server-side fetch helper for Next.js App Router Server Components (SSR).
 * Uses short revalidation for public anonymous requests and no-store for personalized requests.
 */
export async function serverFetch<T>(path: string): Promise<ApiResponse<T> | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    let accessToken: string | undefined;

    if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY) {
      try {
        const { getToken } = await auth();
        const clerkToken = await getToken();
        if (clerkToken) accessToken = clerkToken;
      } catch {
        // Fallback to BFF cookie
      }
    }

    if (!accessToken && sessionCookie) {
      const parsed = decryptPayload<BffSessionData>(sessionCookie);
      if (parsed?.accessToken && parsed.expiresAt > Date.now() + 5_000) {
        accessToken = parsed.accessToken;
      }
    }

    const headers: HeadersInit = {
      Accept: 'application/json',
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const res = await fetch(`${getInternalApiUrl()}${path}`, {
      headers,
      signal: AbortSignal.timeout(15000),
      ...(accessToken ? { cache: 'no-store' as const } : { next: { revalidate: 15 } }),
    });

    if (!res.ok) return null;
    return (await res.json()) as ApiResponse<T>;
  } catch {
    return null;
  }
}

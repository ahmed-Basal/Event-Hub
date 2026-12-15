import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import {
  type BffSessionData,
  decryptPayload,
  getInternalApiUrl,
  getPublicOrigin,
  refreshSessionIfNeeded,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyCsrfOrigin,
} from '@/core/auth/bffSession';

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const ALLOWED_PREFIXES = new Set([
  'activities',
  'account',
  'admin',
  'profiles',
  'notifications',
  'payments',
  'comments',
  'home',
  'audit',
  'users',
]);

const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

function buildSafeUpstreamUrl(segments: string[], search: string): string | null {
  if (!Array.isArray(segments) || segments.length === 0) return null;

  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes('/') || seg.includes('\\')) {
      return null;
    }
  }

  const first = segments[0].toLowerCase();
  if (!ALLOWED_PREFIXES.has(first)) {
    return null;
  }
  if (first === 'payments' && segments[1]?.toLowerCase() === 'webhook') {
    return null;
  }

  const base = getInternalApiUrl();
  const baseUrl = new URL(base.endsWith('/') ? base : `${base}/`);
  const encodedPath = segments.map((s) => encodeURIComponent(s)).join('/');
  const resolved = new URL(`${encodedPath}${search}`, baseUrl);

  if (resolved.origin !== baseUrl.origin || !resolved.pathname.startsWith(baseUrl.pathname)) {
    return null;
  }

  return resolved.toString();
}

async function handleProxy(request: NextRequest, context: RouteContext) {
  const isMutating = request.method !== 'GET' && request.method !== 'HEAD';
  if (isMutating && !verifyCsrfOrigin(request)) {
    return NextResponse.json({ message: 'Forbidden: invalid request origin.' }, { status: 403 });
  }

  const { path } = await context.params;
  const targetUrl = buildSafeUpstreamUrl(path, request.nextUrl.search);
  if (!targetUrl) {
    return NextResponse.json({ message: 'Forbidden API route.' }, { status: 403 });
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ message: 'Request payload too large.' }, { status: 413 });
  }

  let clerkAccessToken: string | null = null;
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY) {
    try {
      const { getToken } = await auth();
      clerkAccessToken = await getToken();
    } catch {
      clerkAccessToken = null;
    }
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  let activeSession: BffSessionData | null = null;
  let shouldRefreshCookie = false;
  let shouldClearCookie = false;

  if (!clerkAccessToken && sessionCookie) {
    const parsed = decryptPayload<BffSessionData>(sessionCookie);
    if (parsed) {
      const refreshed = await refreshSessionIfNeeded(parsed);
      if (refreshed) {
        activeSession = refreshed.session;
        shouldRefreshCookie = refreshed.refreshed;
      } else {
        shouldClearCookie = true;
      }
    } else {
      shouldClearCookie = true;
    }
  }

  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  const accept = request.headers.get('accept');
  const idempotencyKey = request.headers.get('idempotency-key');
  const acceptLanguage = request.headers.get('accept-language');

  if (contentType) headers.set('content-type', contentType);
  if (accept) headers.set('accept', accept);
  if (idempotencyKey) headers.set('idempotency-key', idempotencyKey);
  if (acceptLanguage) headers.set('accept-language', acceptLanguage);
  const bearerToken = clerkAccessToken || activeSession?.accessToken;
  if (bearerToken) {
    headers.set('authorization', `Bearer ${bearerToken}`);
  }

  const body = isMutating ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > MAX_BODY_BYTES) {
    return NextResponse.json({ message: 'Request payload too large.' }, { status: 413 });
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: 'no-store',
    });

    const upstreamContentType = upstream.headers.get('content-type') ?? '';
    if (upstream.status === 403 && upstreamContentType.toLowerCase().includes('text/html')) {
      return NextResponse.json(
        { message: 'DevMeet API is temporarily unavailable. Please try again in a moment.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
      );
    }

    const isNullBodyStatus = upstream.status === 204 || upstream.status === 304;
    const responseBody = isNullBodyStatus ? null : await upstream.arrayBuffer();

    const response = new NextResponse(responseBody, {
      status: upstream.status,
    });

    if (upstreamContentType) {
      response.headers.set('content-type', upstreamContentType);
    }
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    if (shouldRefreshCookie && activeSession) {
      setSessionCookie(response, activeSession, getPublicOrigin(request));
    } else if (shouldClearCookie) {
      response.cookies.delete(SESSION_COOKIE_NAME);
    }

    return response;
  } catch {
    return NextResponse.json(
      { message: 'Cannot connect to DevMeet API.' },
      { status: 502 }
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;

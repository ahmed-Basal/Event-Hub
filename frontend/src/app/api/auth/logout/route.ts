import { NextRequest, NextResponse } from 'next/server';
import {
  type BffSessionData,
  decryptPayload,
  getKeycloakConfig,
  SESSION_COOKIE_NAME,
  verifyCsrfOrigin,
} from '@/core/auth/bffSession';

export async function GET() {
  return NextResponse.json(
    { message: 'Method not allowed. Use POST to sign out.' },
    { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store, private' } }
  );
}

export async function POST(request: NextRequest) {
  if (!verifyCsrfOrigin(request)) {
    return NextResponse.json({ message: 'Forbidden: invalid request origin.' }, { status: 403 });
  }

  const { internalIssuer, clientId } = getKeycloakConfig();
  const cookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = cookie ? decryptPayload<BffSessionData>(cookie) : null;

  if (session?.refreshToken) {
    try {
      await fetch(`${internalIssuer}/protocol/openid-connect/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          refresh_token: session.refreshToken,
        }),
        cache: 'no-store',
      });
    } catch {
      // Best-effort Keycloak session revocation
    }
  }

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.headers.set('Cache-Control', 'no-store, private');
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}

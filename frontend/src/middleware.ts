import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED_PATHS = ['/createActivity', '/manage', '/admin'];
const GUEST_ONLY_PATHS = ['/login', '/register', '/forgot-password'];

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const hasSessionCookie = Boolean(request.cookies.get('devmeet_session')?.value);

  if (PROTECTED_PATHS.some((p) => pathname.startsWith(p)) && !hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('returnTo', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  const hasAuthParam = searchParams.has('error') || searchParams.has('expired');
  if (GUEST_ONLY_PATHS.some((p) => pathname.startsWith(p)) && hasSessionCookie && !hasAuthParam) {
    return NextResponse.redirect(new URL('/activities', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/createActivity/:path*', '/manage/:path*', '/admin/:path*', '/login', '/register', '/forgot-password'],
};

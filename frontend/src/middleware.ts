import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const PROTECTED_PATHS = ['/createActivity', '/manage', '/admin'];
const GUEST_ONLY_PATHS = ['/login', '/register', '/forgot-password'];
const isClerkProtectedRoute = createRouteMatcher([
  '/createActivity(.*)',
  '/manage(.*)',
  '/admin(.*)',
]);

const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (isClerkProtectedRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('returnTo', `${req.nextUrl.pathname}${req.nextUrl.search}`);
      return NextResponse.redirect(loginUrl);
    }
  }
});

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return clerkHandler(request, event);
  }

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
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

const PUBLIC_PATHS = new Set([
  '/',
  '/login',
  '/signup',
  '/pricing',
  '/dashboard',
  '/docs',
  '/api/auth',
  '/api/chat',
  '/api/discovery',
  '/api/graph',
  '/api/events',
  '/api/disruptions',
  '/api/route-planner',
  '/api/swarm-observability',
  '/api/billing/razorpay/webhook',
  '/api/billing/paypal/webhook',
]);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  // Allow all NextAuth routes
  if (pathname.startsWith('/api/auth/')) return true;
  // Allow all docs pages
  if (pathname.startsWith('/docs/')) return true;
  // Allow static files and Next.js internals
  if (pathname.startsWith('/_next/') || pathname.startsWith('/favicon')) return true;
  return false;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Check authentication
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    // API routes return 401, pages redirect to login
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Rate limiting header injection (actual check happens in API routes
  // because middleware can't do DB queries reliably in all environments)
  const response = NextResponse.next();
  response.headers.set('x-user-id', token.sub ?? '');
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};

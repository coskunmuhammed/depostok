import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { getJwtSecretKey } from '@/lib/jwt-secret';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/health', '/manifest.json', '/favicon.ico'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Static assets & public routes bypass
  if (
    PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith('/_next/')) ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get('didim_session')?.value || request.headers.get('Authorization')?.replace('Bearer ', '');

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Yetkisiz erişim: Oturum jetonu bulunamadı.' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Outside the try: a missing key is a server fault, not an invalid session.
  const secretKey = getJwtSecretKey();

  try {
    const { payload } = await jwtVerify(token, secretKey);

    // Pass User and Tenant Data via Custom Request Headers
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-user-id', payload.userId as string);
    requestHeaders.set('x-tenant-id', payload.tenantId as string);
    requestHeaders.set('x-user-email', payload.email as string);
    requestHeaders.set('x-user-roles', JSON.stringify(payload.roles || []));
    requestHeaders.set('x-user-permissions', JSON.stringify(payload.permissions || []));

    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  } catch (error) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Geçersiz veya süresi dolmuş oturum.' }, { status: 401 });
    }
    const response = NextResponse.redirect(new URL('/login', request.url));
    response.cookies.delete('didim_session');
    return response;
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

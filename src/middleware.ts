import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { getJwtSecretKey } from '@/lib/jwt-secret';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/health', '/setup', '/api/setup'];
// Every file in public/, by name: a rule on the shape of a path also matches dynamic API segments.
export const STATIC_FILES = ['/manifest.json', '/favicon.ico'];
const PASSWORD_CHANGE_PATHS = ['/change-password', '/api/auth/change-password', '/api/auth/me', '/api/auth/logout'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/_next/') || PUBLIC_PATHS.includes(pathname) || STATIC_FILES.includes(pathname)) {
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

    if (payload.mustChangePassword && !PASSWORD_CHANGE_PATHS.includes(pathname)) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'Devam etmeden önce şifrenizi değiştirmelisiniz.', code: 'PASSWORD_CHANGE_REQUIRED' },
          { status: 403 }
        );
      }
      return NextResponse.redirect(new URL('/change-password', request.url));
    }

    return NextResponse.next();
  } catch {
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

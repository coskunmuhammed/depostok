import type { NextResponse } from 'next/server';

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set('didim_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 12, // 12 hours, the token's own lifetime
  });
}

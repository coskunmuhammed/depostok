import { NextRequest, NextResponse } from 'next/server';
import { verifyJWTToken } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const token = request.cookies.get('didim_session')?.value || request.headers.get('Authorization')?.replace('Bearer ', '');

  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const payload = await verifyJWTToken(token);
  if (!payload) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: payload.userId,
      tenantId: payload.tenantId,
      name: payload.name,
      email: payload.email,
      roles: payload.roles,
      permissions: payload.permissions,
    },
  });
}

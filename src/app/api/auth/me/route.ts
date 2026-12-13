import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';

// Reads the user from the database, so a disabled account stops counting as signed in at once.
export const GET = apiRoute(
  null,
  async (_request, auth) =>
    NextResponse.json({
      authenticated: true,
      user: {
        id: auth.userId,
        tenantId: auth.tenantId,
        name: auth.name,
        email: auth.email,
        roles: auth.roles,
        permissions: auth.permissions,
      },
    }),
  { allowPasswordChange: true }
);

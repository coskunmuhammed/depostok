import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { AuthError, requireAuthContext } from '@/lib/auth-context';
import { prisma, runAsTenant } from '@/lib/prisma';

/** The signed-in user and their tenant, for server-rendered pages. */
export async function getPageSession() {
  const request = { cookies: await cookies(), headers: await headers() } as unknown as NextRequest;
  try {
    const auth = await requireAuthContext(request);
    const tenant = await runAsTenant(auth.tenantId, () =>
      prisma.tenant.findUniqueOrThrow({ where: { id: auth.tenantId } })
    );
    return { ...auth, tenantName: tenant.name, tenantCode: tenant.code };
  } catch (error) {
    if (error instanceof AuthError) redirect(error.code === 'PASSWORD_CHANGE_REQUIRED' ? '/change-password' : '/login');
    throw error;
  }
}

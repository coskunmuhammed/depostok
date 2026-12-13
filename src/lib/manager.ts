import type { Prisma } from '@prisma/client';
import { resolveAccess, userAccessInclude } from '@/lib/auth-context';

/** A manager is an ADMIN, or anyone whose effective permissions include RETAIL_MANAGER_OVERRIDE. */
export function isManager(roles: string[], permissions: string[]): boolean {
  return roles.includes('ADMIN') || permissions.includes('RETAIL_MANAGER_OVERRIDE');
}

/** The same test for a user row loaded with userAccessInclude. */
export function isManagerUser(user: Prisma.UserGetPayload<{ include: typeof userAccessInclude }>): boolean {
  const { roles, permissions } = resolveAccess(user);
  return isManager(roles, permissions);
}

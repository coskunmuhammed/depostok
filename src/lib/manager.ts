import type { Prisma } from '@prisma/client';

/** A manager is an ADMIN, or anyone whose effective permissions include RETAIL_MANAGER_OVERRIDE. */
export function isManager(roles: string[], permissions: string[]): boolean {
  return roles.includes('ADMIN') || permissions.includes('RETAIL_MANAGER_OVERRIDE');
}

export const managerCandidateInclude = {
  userRoles: { include: { role: { include: { rolePermissions: { include: { permission: true } } } } } },
  userPermissions: { include: { permission: true } },
} satisfies Prisma.UserInclude;

/** The same test for a user row loaded with managerCandidateInclude. */
export function isManagerUser(
  user: Prisma.UserGetPayload<{ include: typeof managerCandidateInclude }>
): boolean {
  const permissions = new Set(
    user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code))
  );
  for (const up of user.userPermissions) {
    if (up.isGranted) permissions.add(up.permission.code);
    else permissions.delete(up.permission.code);
  }
  return isManager(
    user.userRoles.map((ur) => ur.role.name),
    Array.from(permissions)
  );
}

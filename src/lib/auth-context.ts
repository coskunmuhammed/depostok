import { NextRequest } from 'next/server';
import { verifyJWTToken } from '@/lib/auth';
import { prisma, runAsTenant } from '@/lib/prisma';
import { AppError } from '@/lib/errors/app-error';
import type { PermissionCode } from '@/lib/permissions';
import type { Prisma } from '@prisma/client';

export const userAccessInclude = {
  userRoles: { include: { role: { include: { rolePermissions: { include: { permission: true } } } } } },
  userPermissions: { include: { permission: true } },
} satisfies Prisma.UserInclude;

/** Role names and effective permissions: the roles' permissions, then per-user grants and revocations. */
export function resolveAccess(user: Prisma.UserGetPayload<{ include: typeof userAccessInclude }>) {
  const roles = user.userRoles.map((ur) => ur.role.name);
  const permissions = new Set(
    user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code))
  );
  for (const up of user.userPermissions) {
    if (up.isGranted) permissions.add(up.permission.code);
    else permissions.delete(up.permission.code);
  }
  return { roles, permissions: Array.from(permissions) };
}

export interface AuthContext {
  userId: string;
  tenantId: string;
  email: string;
  name: string;
  roles: string[];
  permissions: string[];
}

export class AuthError extends AppError {
  constructor(message: string, statusCode = 401, code?: string) {
    super(message, statusCode, code);
    this.name = 'AuthError';
  }
}

/**
 * Server-Side Authentication & Authorization Context Guard
 * Does NOT rely on client headers. Validates JWT signature, expiration, and queries active user & DB permissions.
 */
export async function requireAuthContext(
  request: NextRequest,
  requiredPermission?: PermissionCode | PermissionCode[],
  options: { allowPasswordChange?: boolean } = {}
): Promise<AuthContext> {
  const token =
    request.cookies.get('didim_session')?.value ||
    request.headers.get('Authorization')?.replace('Bearer ', '');

  if (!token) {
    throw new AuthError('Oturum açılması gereklidir.', 401);
  }

  // 1. Verify JWT Token signature & expiration
  const payload = await verifyJWTToken(token);
  if (!payload || !payload.userId || !payload.tenantId) {
    throw new AuthError('Geçersiz veya süresi dolmuş oturum jetonu.', 401);
  }

  // 2. Fetch User directly from Database to verify active status
  const user = await runAsTenant(payload.tenantId, () =>
    prisma.user.findFirst({
      where: {
        id: payload.userId,
        tenantId: payload.tenantId,
        status: 'ACTIVE',
      },
      include: userAccessInclude,
    })
  );

  if (!user) {
    throw new AuthError('Kullanıcı hesabı bulunamadı veya pasife alınmış.', 401);
  }

  if (user.mustChangePassword && !options.allowPasswordChange) {
    throw new AuthError('Devam etmeden önce şifrenizi değiştirmelisiniz.', 403, 'PASSWORD_CHANGE_REQUIRED');
  }

  // 3. Resolve Real-time Server Permissions from DB
  const { roles: roleNames, permissions } = resolveAccess(user);

  // 4. Check Required Permission (if specified)
  const anyOf = requiredPermission ? [requiredPermission].flat() : [];
  if (anyOf.length && !anyOf.some((code) => permissions.includes(code)) && !roleNames.includes('ADMIN')) {
    throw new AuthError(`Bu işlem için '${anyOf.join("' veya '")}' yetkisi gereklidir.`, 403);
  }

  return {
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    name: user.name,
    roles: roleNames,
    permissions,
  };
}

import React from 'react';
import { PermissionCode, DEFAULT_ROLE_PERMISSIONS } from '@/lib/permissions';

interface PermissionGuardProps {
  permission?: PermissionCode | PermissionCode[]; // a list: any one of them
  roles?: string[]; // user's current roles e.g. ['ADMIN'] or ['STORE_STAFF']
  userPermissions?: string[]; // explicit granted permissions
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function hasPermission(
  requiredPermission?: PermissionCode | PermissionCode[],
  roles: string[] = ['ADMIN'],
  userPermissions: string[] = []
): boolean {
  if (!requiredPermission) return true;
  if (roles.includes('ADMIN')) return true;

  // Explicit user permissions, then the roles' own.
  return [requiredPermission]
    .flat()
    .some(
      (permission) =>
        userPermissions.includes(permission) ||
        roles.some((role) => DEFAULT_ROLE_PERMISSIONS[role]?.includes(permission))
    );
}

export function PermissionGuard({
  permission,
  roles = ['ADMIN'],
  userPermissions = [],
  fallback = null,
  children,
}: PermissionGuardProps) {
  const allowed = hasPermission(permission, roles, userPermissions);

  if (!allowed) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

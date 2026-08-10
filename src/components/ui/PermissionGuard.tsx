import React from 'react';
import { PermissionCode, DEFAULT_ROLE_PERMISSIONS } from '@/lib/permissions';

interface PermissionGuardProps {
  permission?: PermissionCode;
  roles?: string[]; // user's current roles e.g. ['ADMIN'] or ['STORE_STAFF']
  userPermissions?: string[]; // explicit granted permissions
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function hasPermission(
  requiredPermission?: PermissionCode,
  roles: string[] = ['ADMIN'],
  userPermissions: string[] = []
): boolean {
  if (!requiredPermission) return true;
  if (roles.includes('ADMIN')) return true;

  // Check explicit user permissions
  if (userPermissions.includes(requiredPermission)) return true;

  // Check role permissions
  for (const role of roles) {
    const rolePerms = DEFAULT_ROLE_PERMISSIONS[role];
    if (rolePerms && rolePerms.includes(requiredPermission)) {
      return true;
    }
  }

  return false;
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

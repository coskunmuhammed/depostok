// Which permissions each role of a store holds, as its administrator sets them.
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { AppError } from '@/lib/errors/app-error';
import { PERMISSION_LABELS } from '@/lib/permission-labels';
import type { PermissionCode } from '@/lib/permissions';
import { ensurePermissionRecords } from '@/lib/services/permission-records';

const EDITABLE = (Object.keys(PERMISSION_LABELS) as PermissionCode[]).filter((code) => PERMISSION_LABELS[code]);

// A role's own list can be sent back as it was read; only the offered codes are ever changed.
const CODES = Object.keys(PERMISSION_LABELS) as [PermissionCode, ...PermissionCode[]];

const schema = z.object({
  permissions: z.array(z.enum(CODES, { message: 'Bilinmeyen yetki.' })),
});

export async function listRoles(auth: AuthContext) {
  const roles = await prisma.role.findMany({
    where: { tenantId: auth.tenantId },
    include: { rolePermissions: { include: { permission: true } } },
  });
  return roles.map((role) => ({
    id: role.id,
    name: role.name,
    permissions: role.rolePermissions.map((rp) => rp.permission.code),
  }));
}

export type RoleSummary = Awaited<ReturnType<typeof listRoles>>[number];

export async function setRolePermissions(auth: AuthContext, roleId: string, body: unknown) {
  const wanted = new Set<string>(schema.parse(body).permissions);

  await prisma.$transaction(async (tx) => {
    // Two saves of one role must not interleave into a mix of both.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`role:${roleId}`}))`;

    // RolePermission has no row level security, so the role's tenant is checked here.
    const role = await tx.role.findFirst({
      where: { id: roleId, tenantId: auth.tenantId },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!role) throw new AppError('Rol bulunamadı.', 404);
    // ADMIN passes every check whatever it holds, so editing it would only mislead.
    if (role.name === 'ADMIN') throw new AppError('Yönetici rolü her yetkiye sahiptir ve değiştirilemez.');

    const held = new Set(role.rolePermissions.map((rp) => rp.permission.code));
    const added = EDITABLE.filter((code) => wanted.has(code) && !held.has(code));
    const removed = EDITABLE.filter((code) => !wanted.has(code) && held.has(code));
    if (!added.length && !removed.length) return;

    const ids = await ensurePermissionRecords(tx);
    await tx.rolePermission.deleteMany({
      where: { roleId, permissionId: { in: removed.map((code) => ids.get(code)!) } },
    });
    await tx.rolePermission.createMany({
      data: added.map((code) => ({ roleId, permissionId: ids.get(code)! })),
      skipDuplicates: true,
    });
    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'ROLE_PERMISSIONS_UPDATE',
        entity: 'Role',
        entityId: roleId,
        details: { role: role.name, added, removed },
      },
    });
  }, { timeout: 20000 });
}

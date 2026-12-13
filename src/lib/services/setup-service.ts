import { randomUUID } from 'node:crypto';
import { prisma, runAsTenant } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { AppError } from '@/lib/errors/app-error';
import { PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from '@/lib/permissions';

export async function isSetupNeeded(): Promise<boolean> {
  return (await prisma.tenant.count()) === 0;
}

export interface FirstStoreInput {
  storeName: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}

/** Permissions, system roles and the first administrator: what an empty database needs before anyone can sign in. */
export async function createFirstStore(input: FirstStoreInput) {
  const tenantId = randomUUID();
  const passwordHash = await hashPassword(input.adminPassword);
  const codes = Object.keys(PERMISSIONS);

  return runAsTenant(tenantId, () =>
    prisma.$transaction(async (tx) => {
      // Two submissions at once must not both find the database empty.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('depostok-first-run'))`;
      if ((await tx.tenant.count()) > 0) throw new AppError('Kurulum daha önce tamamlanmış.', 409);

      await tx.permission.createMany({
        data: codes.map((code) => ({
          code,
          name: code.replace(/_/g, ' '),
          category: code.split('_')[0],
          description: `${code} yetkisi`,
        })),
        skipDuplicates: true,
      });
      const permissionIds = new Map(
        (await tx.permission.findMany()).map((p) => [p.code, p.id])
      );

      await tx.tenant.create({ data: { id: tenantId, name: input.storeName, code: 'MAGAZA-001' } });

      let adminRoleId = '';
      for (const [name, rolePermissions] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
        const role = await tx.role.create({
          data: { tenantId, name, description: `${name} rolü ve yetkileri`, isSystem: true },
        });
        if (name === 'ADMIN') adminRoleId = role.id;
        await tx.rolePermission.createMany({
          data: rolePermissions.map((code) => ({ roleId: role.id, permissionId: permissionIds.get(code)! })),
        });
      }

      const user = await tx.user.create({
        data: {
          tenantId,
          name: input.adminName,
          email: input.adminEmail,
          passwordHash,
          mustChangePassword: false,
          userRoles: { create: { roleId: adminRoleId } },
        },
      });

      await tx.auditLog.create({
        data: { tenantId, userId: user.id, action: 'FIRST_RUN_SETUP', entity: 'Tenant', entityId: tenantId, details: {} },
      });

      return { tenantId, userId: user.id };
    })
  );
}

import bcrypt from 'bcryptjs';
import { prisma } from '../../src/lib/prisma';

export const MANAGER_PASSWORD = 'Mudur-Sifresi-7!';

/** A real manager of the tenant: MANAGER role, own bcrypt password. */
export async function ensureManager(tenantId: string) {
  const email = 'mudur@didim.com';
  const role = await prisma.role.upsert({
    where: { tenantId_name: { tenantId, name: 'MANAGER' } },
    update: {},
    create: { tenantId, name: 'MANAGER' },
  });
  const permission = await prisma.permission.findUniqueOrThrow({ where: { code: 'RETAIL_MANAGER_OVERRIDE' } });
  await prisma.rolePermission.createMany({
    data: [{ roleId: role.id, permissionId: permission.id }],
    skipDuplicates: true,
  });
  const passwordHash = await bcrypt.hash(MANAGER_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { tenantId_email: { tenantId, email } },
    update: { passwordHash, status: 'ACTIVE' },
    create: { tenantId, name: 'Ayşe Müdür', email, passwordHash },
  });
  await prisma.userRole.createMany({ data: [{ userId: user.id, roleId: role.id }], skipDuplicates: true });
  return user;
}

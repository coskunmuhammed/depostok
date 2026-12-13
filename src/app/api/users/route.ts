import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { hashPassword } from '@/lib/auth';
import { userAccessInclude } from '@/lib/auth-context';
import { isManagerUser } from '@/lib/manager';

export const GET = apiRoute('USER_VIEW', async (request, auth) => {
  const users = await prisma.user.findMany({
    where: { tenantId: auth.tenantId },
    include: {
      ...userAccessInclude,
      locationAccess: {
        include: { warehouse: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const formattedUsers = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    status: u.status,
    createdAt: u.createdAt,
    roles: u.userRoles.map((ur) => ur.role.name),
    isManager: isManagerUser(u),
    hasPin: u.pinHash !== null,
    warehouses: u.locationAccess.map((la) => la.warehouse.name),
  }));

  return NextResponse.json({ success: true, data: formattedUsers });
});

export const POST = apiRoute('USER_MANAGE', async (request, auth) => {
  const body = await request.json();

  const { name, email, password, roleName = 'WAREHOUSE_STAFF' } = body;

  if (!name || !email || !password) {
    return NextResponse.json({ error: 'Ad, e-posta ve şifre zorunludur.' }, { status: 400 });
  }

  const existingUser = await prisma.user.findFirst({
    where: { tenantId: auth.tenantId, email: email.toLowerCase().trim() },
  });

  if (existingUser) {
    return NextResponse.json({ error: 'Bu e-posta adresiyle kayıtlı kullanıcı zaten mevcut.' }, { status: 400 });
  }

  // A role made up on the fly would hold no permission, leaving a user who can do nothing.
  const role = await prisma.role.findFirst({
    where: { tenantId: auth.tenantId, name: roleName },
  });

  if (!role) {
    return NextResponse.json({ error: 'Geçersiz yetki rolü.' }, { status: 400 });
  }

  const user = await prisma.user.create({
    data: {
      tenantId: auth.tenantId,
      name,
      email: email.toLowerCase().trim(),
      passwordHash: await hashPassword(password),
      status: 'ACTIVE',
      userRoles: {
        create: {
          roleId: role.id,
        },
      },
    },
    include: {
      userRoles: { include: { role: true } },
    },
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    userId: auth.userId,
    action: 'USER_CREATE',
    entity: 'User',
    entityId: user.id,
    details: { email: user.email, name: user.name, role: roleName },
  });

  return NextResponse.json({
    success: true,
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      roles: [roleName],
    },
  });
});

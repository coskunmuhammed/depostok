import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'USER_VIEW');

    const users = await prisma.user.findMany({
      where: { tenantId: auth.tenantId },
      include: {
        userRoles: {
          include: { role: true },
        },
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
      warehouses: u.locationAccess.map((la) => la.warehouse.name),
    }));

    return NextResponse.json({ success: true, data: formattedUsers });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'USER_MANAGE');
    const body = await request.json();

    const { name, email, password, roleName = 'DEPO_SORUMLUSU' } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Ad, e-posta ve şifre zorunludur.' }, { status: 400 });
    }

    const existingUser = await prisma.user.findFirst({
      where: { tenantId: auth.tenantId, email: email.toLowerCase().trim() },
    });

    if (existingUser) {
      return NextResponse.json({ error: 'Bu e-posta adresiyle kayıtlı kullanıcı zaten mevcut.' }, { status: 400 });
    }

    // Ensure role exists
    let role = await prisma.role.findFirst({
      where: { tenantId: auth.tenantId, name: roleName },
    });

    if (!role) {
      role = await prisma.role.create({
        data: {
          tenantId: auth.tenantId,
          name: roleName,
          description: `${roleName} Yetki Rolü`,
        },
      });
    }

    const user = await prisma.user.create({
      data: {
        tenantId: auth.tenantId,
        name,
        email: email.toLowerCase().trim(),
        passwordHash: password, // In production, bcrypt hash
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}

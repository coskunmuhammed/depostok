import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { comparePassword, signJWTToken } from '@/lib/auth';
import { createAuditLog } from '@/lib/audit';
import { checkRateLimit, clearRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '127.0.0.1';
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'E-posta ve şifre zorunludur.' },
        { status: 400 }
      );
    }

    const cleanEmail = email.toLowerCase().trim();
    const rateLimitKey = `login:${ip}:${cleanEmail}`;

    // Rate Limiting Check (Max 5 attempts per 15 mins)
    const rateLimit = checkRateLimit(rateLimitKey, 5, 15 * 60 * 1000);
    if (!rateLimit.allowed) {
      const minutesLeft = Math.ceil(rateLimit.resetInMs / (60 * 1000));
      return NextResponse.json(
        { error: `Çok fazla hatalı giriş denemesi. Lütfen ${minutesLeft} dakika sonra tekrar deneyin.` },
        { status: 429 }
      );
    }

    // Find User by Email across Tenants
    const user = await prisma.user.findFirst({
      where: { email: cleanEmail },
      include: {
        tenant: true,
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
        userPermissions: {
          include: {
            permission: true,
          },
        },
      },
    });

    // Generic error message for both user not found and invalid password to prevent account enumeration
    if (!user || user.status !== 'ACTIVE') {
      if (user && user.tenantId) {
        await createAuditLog({
          tenantId: user.tenantId,
          userId: user.id,
          action: 'LOGIN_BLOCKED_OR_INVALID',
          entity: 'User',
          entityId: user.id,
          details: { email: cleanEmail, status: user.status },
          ipAddress: ip,
        });
      }
      return NextResponse.json(
        { error: 'Geçersiz e-posta veya şifre.' },
        { status: 401 }
      );
    }

    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      await createAuditLog({
        tenantId: user.tenantId,
        userId: user.id,
        action: 'LOGIN_FAILED',
        entity: 'User',
        entityId: user.id,
        details: { email: cleanEmail, reason: 'Invalid password' },
        ipAddress: ip,
      });
      return NextResponse.json(
        { error: 'Geçersiz e-posta veya şifre.' },
        { status: 401 }
      );
    }

    // Successful login -> Clear rate limit counter
    clearRateLimit(rateLimitKey);

    // Aggregate Roles and Permissions
    const roleNames = user.userRoles.map((ur) => ur.role.name);
    const permissionSet = new Set<string>();

    for (const ur of user.userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    for (const up of user.userPermissions) {
      if (up.isGranted) {
        permissionSet.add(up.permission.code);
      } else {
        permissionSet.delete(up.permission.code);
      }
    }

    const permissions = Array.from(permissionSet);

    // Generate Signed JWT Token
    const jwtToken = await signJWTToken({
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      name: user.name,
      roles: roleNames,
      permissions,
    });

    // Audit Success Log
    await createAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      entity: 'User',
      entityId: user.id,
      details: { email: user.email, roles: roleNames },
      ipAddress: ip,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
        tenant: {
          id: user.tenant.id,
          name: user.tenant.name,
          code: user.tenant.code,
        },
        roles: roleNames,
        permissions,
      },
    });

    // Set Secure Session Cookie
    response.cookies.set('didim_session', jwtToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12, // 12 hours
    });

    return response;
  } catch (error: any) {
    console.error('Login API Error:', error);
    return NextResponse.json(
      { error: 'Giriş işlemi sırasında sunucu hatası oluştu.' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';
import { comparePassword, hashPassword } from '@/lib/auth';
import { createAuditLog } from '@/lib/audit';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request);
    const body = await request.json();
    const { currentPassword, newPassword } = body;

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Mevcut şifre ve yeni şifre zorunludur.' },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: 'Yeni şifre en az 8 karakter uzunluğunda olmalıdır.' },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: 'Yeni şifre mevcut şifre ile aynı olamaz.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: { id: auth.userId, tenantId: auth.tenantId },
    });

    if (!user) {
      return NextResponse.json({ error: 'Kullanıcı bulunamadı.' }, { status: 404 });
    }

    const isMatch = await comparePassword(currentPassword, user.passwordHash);
    if (!isMatch) {
      return NextResponse.json(
        { error: 'Mevcut şifreniz hatalı.' },
        { status: 400 }
      );
    }

    const newPasswordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
      },
    });

    await createAuditLog({
      tenantId: auth.tenantId,
      userId: auth.userId,
      action: 'PASSWORD_CHANGED',
      entity: 'User',
      entityId: user.id,
      details: { email: user.email },
    });

    return NextResponse.json({
      success: true,
      message: 'Şifreniz başarıyla değiştirildi. Ana sayfaya yönlendiriliyorsunuz.',
    });
  } catch (error: any) {
    if (error.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json(
      { error: 'Şifre değiştirme işlemi sırasında hata oluştu.' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { startCountSession } from '@/lib/services/count-session-service';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_CREATE');
    const sessions = await prisma.countSession.findMany({
      where: { tenantId: auth.tenantId },
      include: {
        warehouse: true,
        createdBy: true,
        approvedBy: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ success: true, data: sessions });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_CREATE');
    const body = await request.json();

    const session = await startCountSession({
      tenantId: auth.tenantId,
      userId: auth.userId,
      warehouseId: body.warehouseId,
      notes: body.notes,
      isBlindCount: body.isBlindCount,
    });

    return NextResponse.json({ success: true, data: session });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

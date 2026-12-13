import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { startCountSession } from '@/lib/services/count-session-service';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_SCAN');
    const sessions = await prisma.countSession.findMany({
      where: { tenantId: auth.tenantId },
      include: {
        warehouse: true,
        createdBy: { select: { id: true, name: true } },
        items: { select: { expectedQuantity: true, countedQuantity: true, scannedByUserId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const data = sessions.map(({ items, ...session }) => {
      // A blind count must not tell the counter what the system expects.
      const hidden = session.isBlindCount && session.status === 'IN_PROGRESS';
      const counted = items.filter((i) => i.scannedByUserId);
      const countedTotal = counted.reduce((sum, i) => sum + i.countedQuantity, 0);
      return {
        ...session,
        lineCount: items.length,
        countedLineCount: counted.length,
        countedTotal,
        expectedTotal: hidden ? null : items.reduce((sum, i) => sum + i.expectedQuantity, 0),
        differenceTotal: hidden ? null : counted.reduce((sum, i) => sum + i.countedQuantity - i.expectedQuantity, 0),
      };
    });

    return NextResponse.json({ success: true, data });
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

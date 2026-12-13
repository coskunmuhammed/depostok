import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { completeCountSession } from '@/lib/services/count-session-service';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_SCAN');
    const { id } = await params;

    // An untouched line still holds 0, so approving it would write the whole shelf off.
    const uncounted = await prisma.countItem.count({
      where: { sessionId: id, tenantId: auth.tenantId, scannedByUserId: null },
    });
    if (uncounted > 0) {
      return NextResponse.json({ error: `${uncounted} satır henüz sayılmadı. Boş rafa 0 girin.` }, { status: 400 });
    }

    const session = await completeCountSession({ tenantId: auth.tenantId, userId: auth.userId, sessionId: id });
    return NextResponse.json({ success: true, data: session });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

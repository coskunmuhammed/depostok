import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { approveCountSession } from '@/lib/services/count-session-service';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_APPROVE');
    const { id: sessionId } = await params;

    // The service also accepts a session still being counted, where untouched lines would read as 0.
    const open = await prisma.countSession.findFirst({
      where: { id: sessionId, tenantId: auth.tenantId, status: 'IN_PROGRESS' },
    });
    if (open) {
      return NextResponse.json({ error: 'Sayım tamamlanmadan onaylanamaz.' }, { status: 400 });
    }

    const movement = await approveCountSession({
      tenantId: auth.tenantId,
      userId: auth.userId,
      sessionId,
    });

    return NextResponse.json({
      success: true,
      message: 'Sayım oturumu onaylandı ve stok düzeltmeleri uygulandı.',
      data: movement,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

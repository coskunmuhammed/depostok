import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { approveCountSession } from '@/lib/services/count-session-service';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_APPROVE');
    const { id: sessionId } = await params;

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

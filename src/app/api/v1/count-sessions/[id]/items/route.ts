import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { recordCountedQuantities } from '@/lib/services/count-session-service';

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_SCAN');
    const { id } = await params;
    const body = await request.json();
    await recordCountedQuantities({
      tenantId: auth.tenantId,
      userId: auth.userId,
      sessionId: id,
      items: body.items,
    });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

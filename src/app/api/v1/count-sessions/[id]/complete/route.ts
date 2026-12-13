import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { completeCountSession } from '@/lib/services/count-session-service';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_SCAN');
    const { id } = await params;

    const session = await completeCountSession({ tenantId: auth.tenantId, userId: auth.userId, sessionId: id });
    return NextResponse.json({ success: true, data: session });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

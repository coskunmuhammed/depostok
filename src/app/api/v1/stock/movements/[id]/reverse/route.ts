import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { reverseStockMovement } from '@/lib/services/reversal-service';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_REVERSE');
    const { id: movementId } = await params;
    const body = await request.json();

    if (!body.reason) {
      return NextResponse.json({ error: 'reason (açıklama) parametresi zorunludur.' }, { status: 400 });
    }

    const reversal = await reverseStockMovement({
      tenantId: auth.tenantId,
      userId: auth.userId,
      movementId,
      reason: body.reason,
    });

    return NextResponse.json({ success: true, data: reversal });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

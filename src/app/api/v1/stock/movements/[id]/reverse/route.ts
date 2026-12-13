import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { reverseStockMovement } from '@/lib/services/reversal-service';

export const POST = apiRoute('STOCK_REVERSE', async (request, auth, { params }: { params: Promise<{ id: string }> }) => {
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
});

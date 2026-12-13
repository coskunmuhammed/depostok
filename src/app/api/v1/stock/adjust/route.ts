import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { processManualStockAdjustment } from '@/lib/services/manual-adjust-service';

export const POST = apiRoute('STOCK_ADJUST', async (req, authCtx) => {
  const body = await req.json();
  const { variantId, locationId, adjustmentType, quantity, reason } = body;
  const idempotencyKey = req.headers.get('x-idempotency-key') || undefined;

  const result = await processManualStockAdjustment({
    tenantId: authCtx.tenantId,
    userId: authCtx.userId,
    variantId,
    locationId,
    adjustmentType,
    quantity: Number(quantity),
    reason,
    idempotencyKey,
  });

  return NextResponse.json({ success: true, data: result });
});

import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { hasPermission } from '@/lib/permissions';
import { processManualStockAdjustment } from '@/lib/services/manual-adjust-service';

export async function POST(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);

    if (!hasPermission('STOCK_ADJUST', authCtx.roles)) {
      return NextResponse.json(
        { success: false, error: 'Stok düzeltme işlemi için STOCK_ADJUST yetkisi gereklidir.' },
        { status: 403 }
      );
    }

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
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Stock adjustment failed' },
      { status: 400 }
    );
  }
}

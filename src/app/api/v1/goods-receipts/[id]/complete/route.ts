import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { completeGoodsReceipt } from '@/lib/services/goods-receipt-service';
import { z } from 'zod';

const completeReceiptSchema = z.object({
  quarantineLocationId: z.string().optional(),
});

export const POST = apiRoute(PERMISSIONS.STOCK_RECEIVE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const idempotencyKey = req.headers.get('x-idempotency-key') || req.headers.get('idempotency-key');

  if (!idempotencyKey) {
    return NextResponse.json(
      { success: false, error: 'Mal kabul kesinleştirme işlemi için x-idempotency-key header zorunludur.' },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const { quarantineLocationId } = completeReceiptSchema.parse(body);

  const hasOverReceivePermission = auth.permissions.includes(PERMISSIONS.PURCHASE_OVER_RECEIVE as any);

  const completed = await completeGoodsReceipt(auth.tenantId, auth.userId, {
    receiptId: id,
    quarantineLocationId,
    hasOverReceivePermission,
    idempotencyKey,
  });

  return NextResponse.json({ success: true, data: completed });
});

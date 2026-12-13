import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { cancelPurchaseOrder } from '@/lib/services/purchase-order-service';
import { z } from 'zod';

const cancelSchema = z.object({
  reason: z.string().optional(),
});

export const POST = apiRoute(PERMISSIONS.PURCHASE_ORDER_CANCEL, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { reason } = cancelSchema.parse(body);

  const updated = await cancelPurchaseOrder(auth.tenantId, auth.userId, id, reason);
  return NextResponse.json({ success: true, data: updated });
});

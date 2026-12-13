import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { approvePurchaseOrder } from '@/lib/services/purchase-order-service';

export const POST = apiRoute(PERMISSIONS.PURCHASE_ORDER_APPROVE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const updated = await approvePurchaseOrder(auth.tenantId, auth.userId, id);
  return NextResponse.json({ success: true, data: updated });
});

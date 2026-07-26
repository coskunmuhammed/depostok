import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { PERMISSIONS } from '@/lib/permissions';
import { cancelPurchaseOrder } from '@/lib/services/purchase-order-service';
import { z } from 'zod';

const cancelSchema = z.object({
  reason: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await requireAuthContext(req, PERMISSIONS.PURCHASE_ORDER_CANCEL);
    const body = await req.json().catch(() => ({}));
    const { reason } = cancelSchema.parse(body);

    const updated = await cancelPurchaseOrder(auth.tenantId, auth.userId, id, reason);
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

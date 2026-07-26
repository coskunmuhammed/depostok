import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { PERMISSIONS } from '@/lib/permissions';
import { createGoodsReceipt } from '@/lib/services/goods-receipt-service';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const createReceiptSchema = z.object({
  supplierId: z.string().min(1, 'Tedarikçi zorunludur.'),
  purchaseOrderId: z.string().optional(),
  warehouseId: z.string().min(1, 'Depo zorunludur.'),
  deliveryNoteNumber: z.string().min(1, 'İrsaliye numarası zorunludur.'),
  deliveryDate: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(
    z.object({
      variantId: z.string().min(1, 'Varyant zorunludur.'),
      purchaseOrderItemId: z.string().optional(),
      targetLocationId: z.string().optional(),
      deliveredQuantity: z.number().int().nonnegative(),
      acceptedQuantity: z.number().int().nonnegative(),
      damagedAcceptedQuantity: z.number().int().nonnegative().optional(),
      rejectedQuantity: z.number().int().nonnegative().optional(),
      unitCostSnapshot: z.number().nonnegative(),
      lotNumber: z.string().optional(),
      notes: z.string().optional(),
    })
  ).min(1, 'En az 1 teslimat kalemi gereklidir.'),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req, PERMISSIONS.STOCK_RECEIVE);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const supplierId = searchParams.get('supplierId');
    const purchaseOrderId = searchParams.get('purchaseOrderId');

    const where: any = { tenantId: auth.tenantId };
    if (status) where.status = status;
    if (supplierId) where.supplierId = supplierId;
    if (purchaseOrderId) where.purchaseOrderId = purchaseOrderId;

    const receipts = await prisma.goodsReceipt.findMany({
      where,
      include: {
        supplier: true,
        warehouse: true,
        purchaseOrder: true,
        items: {
          include: {
            variant: { include: { product: true } },
            targetLocation: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: receipts });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req, PERMISSIONS.STOCK_RECEIVE);
    const body = await req.json();
    const validated = createReceiptSchema.parse(body);

    const receipt = await createGoodsReceipt(auth.tenantId, auth.userId, validated);
    return NextResponse.json({ success: true, data: receipt }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

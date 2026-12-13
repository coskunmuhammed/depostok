import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AppError } from '@/lib/errors/app-error';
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

export const GET = apiRoute(PERMISSIONS.STOCK_RECEIVE, async (req, auth) => {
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
});

export const POST = apiRoute(PERMISSIONS.STOCK_RECEIVE, async (req, auth) => {
  const body = await req.json();
  const validated = createReceiptSchema.parse(body);

  // Completion refuses an over-receipt without this permission, and a draft can be neither edited nor
  // cancelled while it holds the delivery note number, so such a draft must not be created at all.
  if (validated.purchaseOrderId && !auth.permissions.includes(PERMISSIONS.PURCHASE_OVER_RECEIVE)) {
    const orderItems = await prisma.purchaseOrderItem.findMany({
      where: { purchaseOrderId: validated.purchaseOrderId, purchaseOrder: { tenantId: auth.tenantId } },
    });
    for (const orderItem of orderItems) {
      const receiving = validated.items
        .filter((i) => i.purchaseOrderItemId === orderItem.id)
        .reduce((sum, i) => sum + i.acceptedQuantity + (i.damagedAcceptedQuantity ?? 0), 0);
      const remaining = orderItem.orderedQuantity - orderItem.receivedQuantity;
      if (receiving > 0 && receiving > remaining) {
        throw new AppError(
          `Fazla teslimat engellendi: Ürün sipariş kalanı (${remaining}) < Kabul Edilen (${receiving}). Fazla kabul için 'PURCHASE_OVER_RECEIVE' yetkisi gereklidir.`
        );
      }
    }
  }

  const receipt = await createGoodsReceipt(auth.tenantId, auth.userId, validated);
  return NextResponse.json({ success: true, data: receipt }, { status: 201 });
});

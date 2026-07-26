import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { PERMISSIONS } from '@/lib/permissions';
import { createPurchaseOrder } from '@/lib/services/purchase-order-service';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const createPOSchema = z.object({
  supplierId: z.string().min(1, 'Tedarikçi seçimi zorunludur.'),
  warehouseId: z.string().optional(),
  expectedDeliveryDate: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(
    z.object({
      productId: z.string().optional(),
      variantId: z.string().min(1, 'Varyant seçimi zorunludur.'),
      orderedQuantity: z.number().int().positive('Sipariş miktarı pozitif integer olmalıdır.'),
      unitCost: z.number().nonnegative('Birim maliyet 0 veya daha büyük olmalıdır.'),
      discountAmount: z.number().optional(),
      vatRate: z.number().optional(),
      supplierSku: z.string().optional(),
      notes: z.string().optional(),
    })
  ).min(1, 'En az 1 kalem eklenmelidir.'),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req, PERMISSIONS.PURCHASE_ORDER_VIEW);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const supplierId = searchParams.get('supplierId');

    const where: any = { tenantId: auth.tenantId };
    if (status) where.status = status;
    if (supplierId) where.supplierId = supplierId;

    const orders = await prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: true,
        warehouse: true,
        items: {
          include: {
            variant: { include: { product: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: orders });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req, PERMISSIONS.PURCHASE_ORDER_CREATE);
    const body = await req.json();
    const validated = createPOSchema.parse(body);

    const po = await createPurchaseOrder(auth.tenantId, auth.userId, validated);
    return NextResponse.json({ success: true, data: po }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { PERMISSIONS } from '@/lib/permissions';
import { createSupplierReturn } from '@/lib/services/supplier-return-service';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const createSRTSchema = z.object({
  supplierId: z.string().min(1, 'Tedarikçi zorunludur.'),
  goodsReceiptId: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  warehouseId: z.string().min(1, 'Depo zorunludur.'),
  reason: z.string().min(1, 'İade gerekçesi zorunludur.'),
  items: z.array(
    z.object({
      variantId: z.string().min(1, 'Varyant zorunludur.'),
      sourceLocationId: z.string().min(1, 'Kaynak raf lokasyonu zorunludur.'),
      quantity: z.number().int().positive('İade miktarı pozitif integer olmalıdır.'),
      unitCostSnapshot: z.number().nonnegative('Birim maliyet zorunludur.'),
      reason: z.string().optional(),
    })
  ).min(1, 'En az 1 iade kalemi gereklidir.'),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req, PERMISSIONS.SUPPLIER_RETURN_MANAGE);
    const { searchParams } = new URL(req.url);
    const supplierId = searchParams.get('supplierId');
    const status = searchParams.get('status');

    const where: any = { tenantId: auth.tenantId };
    if (supplierId) where.supplierId = supplierId;
    if (status) where.status = status;

    const returns = await prisma.supplierReturn.findMany({
      where,
      include: {
        supplier: true,
        warehouse: true,
        items: {
          include: {
            variant: { include: { product: true } },
            sourceLocation: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: returns });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req, PERMISSIONS.SUPPLIER_RETURN_MANAGE);
    const body = await req.json();
    const validated = createSRTSchema.parse(body);

    const srt = await createSupplierReturn(auth.tenantId, auth.userId, validated);
    return NextResponse.json({ success: true, data: srt }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}

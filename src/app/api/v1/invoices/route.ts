import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { createInvoiceRecord } from '@/lib/services/invoice-matching-service';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const createInvoiceSchema = z.object({
  supplierInvoiceNumber: z.string().min(1, 'Fatura numarası zorunludur.'),
  supplierId: z.string().min(1, 'Tedarikçi zorunludur.'),
  purchaseOrderId: z.string().optional(),
  goodsReceiptId: z.string().optional(),
  invoiceDate: z.string().min(1, 'Fatura tarihi zorunludur.'),
  currency: z.string().optional(),
  notes: z.string().optional(),
  replacesInvoiceId: z.string().optional(),
  items: z.array(
    z.object({
      purchaseOrderItemId: z.string().optional(),
      goodsReceiptItemId: z.string().optional(),
      variantId: z.string().min(1, 'Varyant zorunludur.'),
      supplierSku: z.string().optional(),
      description: z.string().optional(),
      invoicedQuantity: z.number().int().positive('Fatura miktarı pozitif integer olmalıdır.'),
      unitPrice: z.number().nonnegative('Birim fiyat 0 veya daha büyük olmalıdır.'),
      discountAmount: z.number().optional(),
      vatRate: z.number().optional(),
    })
  ).min(1, 'En az 1 fatura kalemi gereklidir.'),
});

export const GET = apiRoute([PERMISSIONS.INVOICE_MATCH_MANAGE, PERMISSIONS.INVOICE_APPROVE], async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const supplierId = searchParams.get('supplierId');
  const status = searchParams.get('status');

  const where: any = { tenantId: auth.tenantId };
  if (supplierId) where.supplierId = supplierId;
  if (status) where.status = status;

  const invoices = await prisma.invoiceRecord.findMany({
    where,
    include: {
      supplier: true,
      // Names only: a whole user row carries the password and PIN hashes.
      createdBy: { select: { name: true } },
      decidedBy: { select: { name: true } },
      replaces: { select: { supplierInvoiceNumber: true } },
      replacedBy: { select: { id: true, supplierInvoiceNumber: true, status: true } },
      purchaseOrder: true,
      goodsReceipt: true,
      snapshot: true,
      items: {
        include: {
          variant: { include: { product: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: invoices });
});

export const POST = apiRoute(PERMISSIONS.INVOICE_MATCH_MANAGE, async (req, auth) => {
  const body = await req.json();
  const validated = createInvoiceSchema.parse(body);

  const invoice = await createInvoiceRecord(auth.tenantId, auth.userId, validated);
  return NextResponse.json({ success: true, data: invoice }, { status: 201 });
});

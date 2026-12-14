import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { updateInvoiceRecord } from '@/lib/services/invoice-matching-service';

const updateInvoiceSchema = z.object({
  supplierInvoiceNumber: z.string().trim().min(1, 'Fatura numarası zorunludur.'),
  invoiceDate: z.string().min(1, 'Fatura tarihi zorunludur.'),
  items: z.array(
    z.object({
      id: z.string().min(1),
      invoicedQuantity: z.number().int().positive('Fatura miktarı pozitif integer olmalıdır.'),
      unitPrice: z.number().nonnegative('Birim fiyat 0 veya daha büyük olmalıdır.'),
      discountAmount: z.number(),
      vatRate: z.number(),
    })
  ).min(1, 'En az 1 fatura kalemi gereklidir.'),
});

export const PUT = apiRoute(PERMISSIONS.INVOICE_MATCH_MANAGE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const input = updateInvoiceSchema.parse(await req.json());
  const result = await updateInvoiceRecord(auth.tenantId, auth.userId, id, input);
  return NextResponse.json({ success: true, data: result });
});

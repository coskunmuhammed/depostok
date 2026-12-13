import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { processSalesReturn } from '@/lib/services/sales-return-service';
import { sendCardRefund } from '@/lib/services/fiscal-service';

export const POST = apiRoute(null, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json();

  const idempotencyKey =
    req.headers.get('x-idempotency-key') || body.idempotencyKey || `RET_${Date.now()}`;

  const salesReturn = await processSalesReturn(auth, {
    ...body,
    saleId: id,
    idempotencyKey,
  });

  const fiscal = await prisma.fiscalDocument.findFirst({ where: { saleId: id }, select: { receiptNo: true } });
  // The goods are back whatever the device answers; a refund that fails stays listed until someone settles it.
  const cardRefund = fiscal ? await sendCardRefund(auth, salesReturn!.id).catch((error) => {
    console.error('Card refund error:', error);
    return { returnId: salesReturn!.id, status: 'UNKNOWN', message: 'Kart iadesini Yazar Kasa ekranından kontrol edin.' };
  }) : null;

  return NextResponse.json({ success: true, data: salesReturn, fiscalReceiptNo: fiscal?.receiptNo ?? null, cardRefund });
});

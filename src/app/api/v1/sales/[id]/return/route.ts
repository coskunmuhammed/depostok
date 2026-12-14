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
  const invoice = await prisma.eInvoice.findFirst({ where: { saleId: id, status: 'ISSUED' }, select: { id: true, number: true } });
  // What the return document refers to: the cashier attaches it to the gider pusulası.
  const saleDocument = invoice
    ? `${invoice.number ?? invoice.id} numaralı e-Arşiv faturasını`
    : fiscal && `${fiscal.receiptNo} numaralı fişi`;
  // The goods are back whatever the device answers; a refund that fails stays listed until someone settles it.
  const cardRefund = fiscal ? await sendCardRefund(auth, salesReturn!.id).catch((error) => {
    console.error('Card refund error:', error);
    return { returnId: salesReturn!.id, status: 'UNKNOWN', message: 'Kart iadesini Yazar Kasa ekranından kontrol edin.' };
  }) : null;

  const buyerInvoiceNo = salesReturn!.buyerInvoiceNo;
  return NextResponse.json({ success: true, data: salesReturn, saleDocument, buyerInvoiceNo, cardRefund });
});

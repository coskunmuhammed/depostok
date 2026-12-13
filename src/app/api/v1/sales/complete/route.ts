import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { completeSale } from '@/lib/services/pos-service';
import { sendSaleToDevice } from '@/lib/services/fiscal-service';

export const POST = apiRoute('RETAIL_SALE_CREATE', async (req, auth) => {
  const body = await req.json();

  const idempotencyKey =
    req.headers.get('x-idempotency-key') || body.idempotencyKey || `POS_SALE_${Date.now()}`;

  const sale = await completeSale(auth, {
    ...body,
    idempotencyKey,
  });

  // The device is spoken to only after the sale is committed: it takes as long as a card payment does.
  const fiscal = sale?.status === 'AWAITING_FISCAL' ? await sendSaleToDevice(auth, sale.id) : null;

  return NextResponse.json({
    success: true,
    data: fiscal ? { ...sale, status: fiscal.saleStatus } : sale,
    fiscal,
  });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { completeSale } from '@/lib/services/pos-service';

export const POST = apiRoute('RETAIL_SALE_CREATE', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json();

  const idempotencyKey =
    req.headers.get('x-idempotency-key') || body.idempotencyKey || `POS_SALE_${Date.now()}`;

  const sale = await completeSale(auth, {
    ...body,
    idempotencyKey,
  });

  return NextResponse.json({ success: true, data: sale });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { processSalesReturn } from '@/lib/services/sales-return-service';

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

  return NextResponse.json({ success: true, data: salesReturn });
});

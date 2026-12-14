import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AppError } from '@/lib/errors/app-error';
import { prisma } from '@/lib/prisma';
import { completeSale } from '@/lib/services/pos-service';
import { getFiscalState, sendSaleToDevice } from '@/lib/services/fiscal-service';

export const POST = apiRoute('RETAIL_SALE_CREATE', async (req, auth) => {
  const body = await req.json();

  const idempotencyKey =
    req.headers.get('x-idempotency-key') || body.idempotencyKey || `POS_SALE_${Date.now()}`;

  let sale;
  try {
    sale = await completeSale(auth, { ...body, idempotencyKey });
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== 'IDEMPOTENCY_PAYLOAD_MISMATCH') throw error;
    // The cart changed after a lost answer: the till shows the sale that answer was about.
    const earlier = await prisma.sale.findFirstOrThrow({ where: { idempotencyKey }, select: { id: true } });
    const state = await getFiscalState(auth, earlier.id);
    return NextResponse.json(
      { success: false, error: error.message, code: error.code, fiscal: state.jobStatus ? state : null },
      { status: error.statusCode }
    );
  }

  // The device is spoken to only after the sale is committed: it takes as long as a card payment does.
  // A repeated request for a fiscal sale gets its device state, never a look-alike receipt.
  const state = sale ? await getFiscalState(auth, sale.id) : null;
  const fiscal = !state?.jobStatus
    ? null
    : state.saleStatus === 'AWAITING_FISCAL'
      ? await sendSaleToDevice(auth, state.saleId)
      : state;

  return NextResponse.json({
    success: true,
    data: fiscal ? { ...sale, status: fiscal.saleStatus } : sale,
    fiscal,
  });
});

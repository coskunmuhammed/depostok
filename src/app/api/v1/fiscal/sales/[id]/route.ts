import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AppError } from '@/lib/errors/app-error';
import { cancelWaitingSale, confirmReceiptNumber, declareNotPrinted, sendSaleToDevice } from '@/lib/services/fiscal-service';

export const POST = apiRoute('RETAIL_SALE_CREATE', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { action, receiptNo } = await req.json();
  const run = {
    send: () => sendSaleToDevice(auth, id),
    cancel: () => cancelWaitingSale(auth, id),
    confirm: () => confirmReceiptNumber(auth, id, receiptNo),
    'not-printed': () => declareNotPrinted(auth, id),
  }[action as string];
  if (!run) throw new AppError('Geçersiz işlem.');
  return NextResponse.json({ success: true, data: await run() });
});

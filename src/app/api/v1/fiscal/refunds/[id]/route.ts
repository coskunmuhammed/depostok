import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AppError } from '@/lib/errors/app-error';
import { sendCardRefund, settleCardRefund } from '@/lib/services/fiscal-service';

/** `id` is the sales return the card money belongs to. */
export const POST = apiRoute(null, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { action } = await req.json();
  if (action === 'send') return NextResponse.json({ success: true, data: await sendCardRefund(auth, id) });
  if (action === 'done' || action === 'not-done') {
    return NextResponse.json({ success: true, data: await settleCardRefund(auth, id, action === 'done') });
  }
  throw new AppError('Geçersiz işlem.');
});

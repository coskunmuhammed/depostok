import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { previewSalesReturn } from '@/lib/services/sales-return-service';

/** What a return of the chosen items would give back, and how, before it is taken. */
export const POST = apiRoute(null, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json();
  const refund = await previewSalesReturn(auth, { items: body.items, saleId: id });
  return NextResponse.json({ success: true, data: refund });
});

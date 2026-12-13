import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getSaleDetail } from '@/lib/services/pos-service';

export const GET = apiRoute('RETAIL_SALE_VIEW', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const sale = await getSaleDetail(auth, id);
  return NextResponse.json({ success: true, data: sale });
});

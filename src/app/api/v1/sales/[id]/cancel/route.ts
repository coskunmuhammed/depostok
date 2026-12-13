import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { cancelSale } from '@/lib/services/pos-service';

export const POST = apiRoute('RETAIL_SALE_CREATE', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const result = await cancelSale(auth, id);
  return NextResponse.json({ success: true, data: result });
});

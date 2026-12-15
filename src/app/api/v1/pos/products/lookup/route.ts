import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { lookupPosProduct } from '@/lib/services/pos-service';

export const GET = apiRoute('RETAIL_POS_ACCESS', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q') || searchParams.get('barcode') || '';
  const registerId = searchParams.get('registerId') || undefined;
  const customerId = searchParams.get('customerId') || undefined;

  if (!query.trim()) {
    return NextResponse.json({ success: true, data: [] });
  }

  const results = await lookupPosProduct(auth, query, registerId, customerId);
  return NextResponse.json({ success: true, data: results });
});

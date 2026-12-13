import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { executeBulkPriceUpdate } from '@/lib/services/price-service';

export const POST = apiRoute('PRICE_LIST_MANAGE', async (req, auth) => {
  const body = await req.json();

  const result = await executeBulkPriceUpdate(auth, body);

  return NextResponse.json({ success: true, data: result });
});

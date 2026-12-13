import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { calculateRetailCart } from '@/lib/services/campaign-service';

export const POST = apiRoute('RETAIL_POS_ACCESS', async (req, auth) => {
  const body = await req.json();
  const { items } = body;

  const result = await calculateRetailCart(auth.tenantId, items || []);
  return NextResponse.json({ success: true, data: result });
});

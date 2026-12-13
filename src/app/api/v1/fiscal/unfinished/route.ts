import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { listUnfinished } from '@/lib/services/fiscal-service';

export const GET = apiRoute('RETAIL_SALE_CREATE', async (req, auth) => {
  const registerId = req.nextUrl.searchParams.get('registerId') || undefined;
  return NextResponse.json({ success: true, data: await listUnfinished(auth, registerId) });
});

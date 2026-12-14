import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { checkConnection } from '@/lib/services/fiscal-service';

export const GET = apiRoute('RETAIL_SALE_CREATE', async (req, auth) => {
  const registerId = req.nextUrl.searchParams.get('registerId') ?? '';
  return NextResponse.json({ success: true, data: await checkConnection(auth, registerId) });
});

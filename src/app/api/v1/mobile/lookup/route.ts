import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { lookupProductByBarcode } from '@/lib/services/mobile-lookup-service';

export const GET = apiRoute('PRODUCT_VIEW', async (request, auth) => {
  const barcode = request.nextUrl.searchParams.get('barcode');

  if (!barcode) {
    return NextResponse.json({ error: 'barcode parametresi gereklidir.' }, { status: 400 });
  }

  const data = await lookupProductByBarcode(auth, barcode);
  return NextResponse.json({ success: true, data });
});

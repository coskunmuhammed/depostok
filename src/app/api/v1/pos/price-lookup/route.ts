import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { lookupProductPrice } from '@/lib/services/pos-service';

export const POST = apiRoute('RETAIL_POS_ACCESS', async (req, auth) => {
  const body = await req.json();
  const { barcode, registerId } = body;

  if (!barcode) {
    return NextResponse.json({ success: false, error: 'Barkod zorunludur.' }, { status: 400 });
  }

  const priceInfo = await lookupProductPrice(auth, barcode, registerId);
  return NextResponse.json({ success: true, data: priceInfo });
});

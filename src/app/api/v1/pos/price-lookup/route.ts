import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { lookupProductPrice } from '@/lib/services/pos-service';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const body = await req.json();
    const { barcode, registerId } = body;

    if (!barcode) {
      return NextResponse.json({ success: false, error: 'Barkod zorunludur.' }, { status: 400 });
    }

    const priceInfo = await lookupProductPrice(auth, barcode, registerId);
    return NextResponse.json({ success: true, data: priceInfo });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

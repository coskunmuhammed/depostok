import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { lookupPosProduct } from '@/lib/services/pos-service';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q') || searchParams.get('barcode') || '';
    const registerId = searchParams.get('registerId') || undefined;

    if (!query.trim()) {
      return NextResponse.json({ success: true, data: [] });
    }

    const results = await lookupPosProduct(auth, query, registerId);
    return NextResponse.json({ success: true, data: results });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

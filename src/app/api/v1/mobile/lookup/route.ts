import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { lookupProductByBarcode } from '@/lib/services/mobile-lookup-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_VIEW');
    const barcode = request.nextUrl.searchParams.get('barcode');

    if (!barcode) {
      return NextResponse.json({ error: 'barcode parametresi gereklidir.' }, { status: 400 });
    }

    const data = await lookupProductByBarcode(auth, barcode);
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Ürün sorgulama sırasında hata oluştu.' },
      { status: error.statusCode || 400 }
    );
  }
}

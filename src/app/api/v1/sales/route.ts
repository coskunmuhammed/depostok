import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getSalesHistory, holdSale, getHeldSales } from '@/lib/services/pos-service';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const { searchParams } = new URL(req.url);

    const isHeldOnly = searchParams.get('held') === 'true';
    const registerId = searchParams.get('registerId') || undefined;

    if (isHeldOnly && registerId) {
      const heldSales = await getHeldSales(auth, registerId);
      return NextResponse.json({ success: true, data: heldSales });
    }

    const startDate = searchParams.get('startDate') || undefined;
    const endDate = searchParams.get('endDate') || undefined;
    const userId = searchParams.get('userId') || undefined;
    const paymentType = searchParams.get('paymentType') || undefined;
    const saleNumber = searchParams.get('saleNumber') || undefined;
    const barcode = searchParams.get('barcode') || undefined;
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '20', 10);

    const result = await getSalesHistory(auth, {
      startDate,
      endDate,
      registerId,
      userId,
      paymentType,
      saleNumber,
      barcode,
      page,
      limit,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const body = await req.json();

    const sale = await holdSale(auth, body);
    return NextResponse.json({ success: true, data: sale });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

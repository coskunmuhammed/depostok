import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { completeSale } from '@/lib/services/pos-service';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getAuthContext(req);
    const body = await req.json();

    const idempotencyKey =
      req.headers.get('x-idempotency-key') || body.idempotencyKey || `POS_SALE_${Date.now()}`;

    const sale = await completeSale(auth, {
      ...body,
      idempotencyKey,
    });

    return NextResponse.json({ success: true, data: sale });
  } catch (err: any) {
    const status = err.message?.includes('IDEMPOTENCY') ? 409 : 400;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}

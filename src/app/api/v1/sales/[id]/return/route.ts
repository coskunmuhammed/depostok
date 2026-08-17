import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { processSalesReturn } from '@/lib/services/sales-return-service';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getAuthContext(req);
    const body = await req.json();

    const idempotencyKey =
      req.headers.get('x-idempotency-key') || body.idempotencyKey || `RET_${Date.now()}`;

    const salesReturn = await processSalesReturn(auth, {
      ...body,
      saleId: id,
      idempotencyKey,
    });

    return NextResponse.json({ success: true, data: salesReturn });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

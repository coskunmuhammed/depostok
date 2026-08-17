import { NextRequest, NextResponse } from 'next/server';
import { simulateDualRegisterConcurrency } from '@/lib/services/pos-test-lab-service';

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const body = await req.json();

    if (!body.variantId) {
      return NextResponse.json({ success: false, error: 'variantId zorunludur' }, { status: 400 });
    }

    const result = await simulateDualRegisterConcurrency(tenantId, body.variantId);

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

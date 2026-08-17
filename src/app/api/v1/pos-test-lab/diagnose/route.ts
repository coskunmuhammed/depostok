import { NextRequest, NextResponse } from 'next/server';
import { diagnoseBarcode } from '@/lib/services/pos-test-lab-service';

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const body = await req.json();

    const diagnosis = await diagnoseBarcode(tenantId, body.barcode);

    return NextResponse.json({ success: true, data: diagnosis });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

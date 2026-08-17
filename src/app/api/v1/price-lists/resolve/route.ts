import { NextRequest, NextResponse } from 'next/server';
import { resolveRetailPrice } from '@/lib/services/price-service';

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const body = await req.json();

    const result = await resolveRetailPrice({
      tenantId,
      variantId: body.variantId,
      branchId: body.branchId,
      customerId: body.customerId,
      customerGroupId: body.customerGroupId,
      date: body.date ? new Date(body.date) : undefined,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

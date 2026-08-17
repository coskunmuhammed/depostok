import { NextRequest, NextResponse } from 'next/server';
import { executeBulkPriceUpdate } from '@/lib/services/price-service';

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'ADMIN').split(',');

    const body = await req.json();

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['PRICE_LIST_MANAGE'],
    };

    const result = await executeBulkPriceUpdate(auth, body);

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

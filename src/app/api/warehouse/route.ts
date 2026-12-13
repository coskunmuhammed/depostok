import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { listWarehouses } from '@/lib/services/location-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_VIEW');
    const warehouses = await listWarehouses(auth.tenantId);
    return NextResponse.json({ success: true, data: warehouses });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { calculateSmartStockAlerts } from '@/lib/services/stock-alert-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_VIEW');
    const alerts = await calculateSmartStockAlerts(auth.tenantId);
    return NextResponse.json({ success: true, data: alerts });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

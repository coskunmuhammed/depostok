import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { calculateSmartStockAlerts } from '@/lib/services/stock-alert-service';

export const GET = apiRoute('STOCK_VIEW', async (_request, auth) => {
  const alerts = await calculateSmartStockAlerts(auth.tenantId);
  return NextResponse.json({ success: true, data: alerts });
});

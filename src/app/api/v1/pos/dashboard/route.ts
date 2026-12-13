import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getPosDashboardStats } from '@/lib/services/pos-service';

export const GET = apiRoute('RETAIL_REPORT_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);

  const registerId = searchParams.get('registerId') || undefined;
  const warehouseId = searchParams.get('warehouseId') || undefined;
  const startDate = searchParams.get('startDate') || undefined;
  const endDate = searchParams.get('endDate') || undefined;

  const stats = await getPosDashboardStats(auth, {
    registerId,
    warehouseId,
    startDate,
    endDate,
  });

  return NextResponse.json({ success: true, data: stats });
});

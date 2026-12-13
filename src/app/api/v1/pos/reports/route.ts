import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getRetailReports } from '@/lib/services/retail-report-service';

export const GET = apiRoute('RETAIL_REPORT_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);

  const reportType = (searchParams.get('reportType') || 'SALES_SUMMARY') as any;
  const dateFrom = searchParams.get('dateFrom') || undefined;
  const dateTo = searchParams.get('dateTo') || undefined;
  const registerId = searchParams.get('registerId') || undefined;
  const cashierId = searchParams.get('cashierId') || undefined;

  const data = await getRetailReports(auth, {
    reportType,
    dateFrom,
    dateTo,
    registerId,
    cashierId,
  });

  return NextResponse.json({ success: true, data });
});

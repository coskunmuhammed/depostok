import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getRetailReports } from '@/lib/services/retail-report-service';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getEndOfDaySummaryReport } from '@/lib/services/retail-report-service';

export const GET = apiRoute('RETAIL_CLOSE_REPORT_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const registerSessionId = searchParams.get('registerSessionId');

  if (!registerSessionId) {
    return NextResponse.json(
      { success: false, error: 'registerSessionId parametresi zorunludur.' },
      { status: 400 }
    );
  }

  const report = await getEndOfDaySummaryReport(auth, registerSessionId);
  return NextResponse.json({ success: true, data: report });
});

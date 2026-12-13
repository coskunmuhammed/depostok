import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { listReportSessions } from '@/lib/services/retail-report-service';

export const GET = apiRoute('RETAIL_CLOSE_REPORT_VIEW', async (_req, auth) => {
  return NextResponse.json({ success: true, data: await listReportSessions(auth) });
});

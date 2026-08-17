import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getEndOfDaySummaryReport } from '@/lib/services/retail-report-service';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

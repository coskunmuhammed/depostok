import { NextRequest, NextResponse } from 'next/server';
import {
  getRetailKpiMetrics,
  getSizeCurveAnalysis,
  getColorPerformanceAnalysis,
  getMarkdownSuggestions,
} from '@/lib/services/retail-analytics-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'MANAGER').split(',');

    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get('startDate') ? new Date(searchParams.get('startDate')!) : undefined;
    const endDate = searchParams.get('endDate') ? new Date(searchParams.get('endDate')!) : undefined;
    const branchId = searchParams.get('branchId') || undefined;

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['RETAIL_ANALYTICS_VIEW'],
    };

    const metrics = await getRetailKpiMetrics(auth, startDate, endDate, branchId);

    return NextResponse.json({ success: true, data: metrics });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

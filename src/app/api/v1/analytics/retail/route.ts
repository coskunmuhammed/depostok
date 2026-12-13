import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import {
  getRetailKpiMetrics,
  getSizeCurveAnalysis,
  getColorPerformanceAnalysis,
  getMarkdownSuggestions,
} from '@/lib/services/retail-analytics-service';

export const GET = apiRoute('RETAIL_ANALYTICS_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const startDate = searchParams.get('startDate') ? new Date(searchParams.get('startDate')!) : undefined;
  const endDate = searchParams.get('endDate') ? new Date(searchParams.get('endDate')!) : undefined;
  const branchId = searchParams.get('branchId') || undefined;

  const metrics = await getRetailKpiMetrics(auth, startDate, endDate, branchId);

  return NextResponse.json({ success: true, data: metrics });
});

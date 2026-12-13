import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getSizeCurveAnalysis } from '@/lib/services/retail-analytics-service';

export const GET = apiRoute('RETAIL_ANALYTICS_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const categoryId = searchParams.get('categoryId') || undefined;

  const sizeCurve = await getSizeCurveAnalysis(auth, categoryId);

  return NextResponse.json({ success: true, data: sizeCurve });
});

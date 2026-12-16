import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { canViewCost } from '@/lib/cost-visibility';
import { getDashboardSummary } from '@/lib/services/dashboard-service';

// Short-term in-memory cache keyed by tenant & scope
const cacheMap = new Map<string, { data: any; expiresAt: number }>();
const CACHE_TTL_MS = 15000; // 15 seconds TTL

export const GET = apiRoute('STOCK_VIEW', async (req, authCtx) => {
  const { searchParams } = new URL(req.url);

  const warehouseId = searchParams.get('warehouseId') || undefined;
  const dateFrom = searchParams.get('dateFrom') || undefined;
  const dateTo = searchParams.get('dateTo') || undefined;

  const costVisible = canViewCost(authCtx);
  // The cost flag is in the key so that a summary cached before COST_VIEW was taken away is not served after.
  const cacheKey = `${authCtx.tenantId}:${authCtx.userId}:${costVisible}:${warehouseId || 'ALL'}:${dateFrom || ''}:${dateTo || ''}`;
  const cached = cacheMap.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ success: true, data: cached.data, cached: true });
  }

  const summary = await getDashboardSummary({
    tenantId: authCtx.tenantId,
    warehouseId,
    dateFrom,
    dateTo,
    costVisible,
  });

  cacheMap.set(cacheKey, {
    data: summary,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return NextResponse.json({ success: true, data: summary, cached: false });
});

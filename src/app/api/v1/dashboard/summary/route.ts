import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getDashboardSummary } from '@/lib/services/dashboard-service';

// Short-term in-memory cache keyed by tenant & scope
const cacheMap = new Map<string, { data: any; expiresAt: number }>();
const CACHE_TTL_MS = 15000; // 15 seconds TTL

export async function GET(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
    const { searchParams } = new URL(req.url);

    const warehouseId = searchParams.get('warehouseId') || undefined;
    const dateFrom = searchParams.get('dateFrom') || undefined;
    const dateTo = searchParams.get('dateTo') || undefined;

    const cacheKey = `${authCtx.tenantId}:${authCtx.userId}:${warehouseId || 'ALL'}:${dateFrom || ''}:${dateTo || ''}`;
    const cached = cacheMap.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({ success: true, data: cached.data, cached: true });
    }

    const summary = await getDashboardSummary({
      tenantId: authCtx.tenantId,
      warehouseId,
      dateFrom,
      dateTo,
    });

    cacheMap.set(cacheKey, {
      data: summary,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return NextResponse.json({ success: true, data: summary, cached: false });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Dashboard summary fetch failed' },
      { status: 500 }
    );
  }
}

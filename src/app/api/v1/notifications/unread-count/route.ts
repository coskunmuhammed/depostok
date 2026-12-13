import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getUnreadCount } from '@/lib/services/notification-service';

export const GET = apiRoute(null, async (req, authCtx) => {
  const count = await getUnreadCount(authCtx.tenantId, authCtx.userId);

  return NextResponse.json({ success: true, count });
});

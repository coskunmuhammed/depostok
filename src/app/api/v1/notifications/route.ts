import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getNotifications } from '@/lib/services/notification-service';

export const GET = apiRoute(null, async (req, authCtx) => {
  const { searchParams } = new URL(req.url);
  const unreadOnly = searchParams.get('unread') === 'true';

  const list = await getNotifications(
    authCtx.tenantId,
    authCtx.userId,
    unreadOnly ? false : undefined
  );

  return NextResponse.json({ success: true, data: list });
});

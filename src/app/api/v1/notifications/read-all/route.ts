import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { markAllNotificationsAsRead } from '@/lib/services/notification-service';

export const POST = apiRoute(null, async (req, authCtx) => {
  await markAllNotificationsAsRead(authCtx.tenantId, authCtx.userId);

  return NextResponse.json({ success: true, message: 'All notifications marked as read' });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { markNotificationAsRead } from '@/lib/services/notification-service';

export const POST = apiRoute(null, async (req, authCtx, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;

  const { count } = await markNotificationAsRead(authCtx.tenantId, authCtx.userId, id);
  // Another user's notification answers like a missing one, so the id tells nothing about whose it is.
  if (count === 0) {
    return NextResponse.json({ success: false, error: 'Bildirim bulunamadı.' }, { status: 404 });
  }

  return NextResponse.json({ success: true, message: 'Notification marked as read' });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { markNotificationAsRead } from '@/lib/services/notification-service';

export const POST = apiRoute(null, async (req, authCtx, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;

  await markNotificationAsRead(authCtx.tenantId, id);

  return NextResponse.json({ success: true, message: 'Notification marked as read' });
});

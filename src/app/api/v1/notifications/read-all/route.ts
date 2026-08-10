import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { markAllNotificationsAsRead } from '@/lib/services/notification-service';

export async function POST(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
    await markAllNotificationsAsRead(authCtx.tenantId, authCtx.userId);

    return NextResponse.json({ success: true, message: 'All notifications marked as read' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Mark all read failed' },
      { status: 500 }
    );
  }
}

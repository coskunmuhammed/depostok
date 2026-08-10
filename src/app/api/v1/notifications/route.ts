import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getNotifications } from '@/lib/services/notification-service';

export async function GET(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
    const { searchParams } = new URL(req.url);
    const unreadOnly = searchParams.get('unread') === 'true';

    const list = await getNotifications(
      authCtx.tenantId,
      authCtx.userId,
      unreadOnly ? false : undefined
    );

    return NextResponse.json({ success: true, data: list });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Notifications fetch failed' },
      { status: 500 }
    );
  }
}

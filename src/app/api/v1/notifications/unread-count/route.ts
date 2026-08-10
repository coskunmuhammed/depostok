import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getUnreadCount } from '@/lib/services/notification-service';

export async function GET(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
    const count = await getUnreadCount(authCtx.tenantId, authCtx.userId);

    return NextResponse.json({ success: true, count });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Unread count fetch failed' },
      { status: 500 }
    );
  }
}

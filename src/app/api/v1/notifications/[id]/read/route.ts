import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { markNotificationAsRead } from '@/lib/services/notification-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCtx = await getAuthContext(req);
    const { id } = await params;

    await markNotificationAsRead(authCtx.tenantId, id);

    return NextResponse.json({ success: true, message: 'Notification marked as read' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Mark read failed' },
      { status: 500 }
    );
  }
}

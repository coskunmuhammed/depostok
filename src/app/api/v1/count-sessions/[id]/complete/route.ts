import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { completeCountSession } from '@/lib/services/count-session-service';

export const POST = apiRoute('COUNT_SCAN', async (request, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;

  const session = await completeCountSession({ tenantId: auth.tenantId, userId: auth.userId, sessionId: id });
  return NextResponse.json({ success: true, data: session });
});

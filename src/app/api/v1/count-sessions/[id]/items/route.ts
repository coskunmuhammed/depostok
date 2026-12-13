import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { recordCountedQuantities } from '@/lib/services/count-session-service';

export const PUT = apiRoute('COUNT_SCAN', async (request, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await request.json();
  await recordCountedQuantities({
    tenantId: auth.tenantId,
    userId: auth.userId,
    sessionId: id,
    items: body.items,
  });
  return NextResponse.json({ success: true });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { approveCountSession } from '@/lib/services/count-session-service';

export const POST = apiRoute('COUNT_APPROVE', async (request, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id: sessionId } = await params;

  const movement = await approveCountSession({
    tenantId: auth.tenantId,
    userId: auth.userId,
    sessionId,
  });

  return NextResponse.json({
    success: true,
    message: 'Sayım oturumu onaylandı ve stok düzeltmeleri uygulandı.',
    data: movement,
  });
});

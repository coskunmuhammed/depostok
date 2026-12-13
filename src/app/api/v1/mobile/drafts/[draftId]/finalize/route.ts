import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { finalizeOperationDraft } from '@/lib/services/draft-finalize-service';

export const POST = apiRoute('STOCK_RECEIVE', async (request, auth, { params }: { params: Promise<{ draftId: string }> }) => {
  const { draftId } = await params;
  const body = await request.json().catch(() => ({}));

  const movement = await finalizeOperationDraft({
    tenantId: auth.tenantId,
    userId: auth.userId,
    draftId,
    targetLocationId: body.targetLocationId,
    sourceLocationId: body.sourceLocationId,
  });

  return NextResponse.json({ success: true, data: movement });
});

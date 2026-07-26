import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { finalizeOperationDraft } from '@/lib/services/draft-finalize-service';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ draftId: string }> }
) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_RECEIVE');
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}

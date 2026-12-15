import { NextResponse } from 'next/server';
import { DraftType } from '@prisma/client';
import { apiRoute } from '@/lib/api';
import type { PermissionCode } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { finalizeOperationDraft } from '@/lib/services/draft-finalize-service';
import { recordCountDraft } from '@/lib/services/count-draft-service';

// A count draft only adds counted quantities to a count session, so counting staff may send it;
// stock changes later, when someone with COUNT_APPROVE approves the session.
const FINALIZE_PERMISSION: Record<DraftType, PermissionCode> = {
  RECEIPT: 'STOCK_RECEIVE',
  TRANSFER: 'STOCK_RECEIVE',
  COUNT: 'COUNT_SCAN',
};

export const POST = apiRoute(null, async (request, auth, { params }: { params: Promise<{ draftId: string }> }) => {
  const { draftId } = await params;
  const body = await request.json().catch(() => ({}));

  const draft = await prisma.operationDraft.findFirst({
    where: { id: draftId, tenantId: auth.tenantId },
    select: { type: true },
  });
  if (!draft) {
    return NextResponse.json({ error: 'Taslak bulunamadı.' }, { status: 404 });
  }
  const permission = FINALIZE_PERMISSION[draft.type];
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes(permission)) {
    return NextResponse.json({ error: `Bu işlem için '${permission}' yetkisi gereklidir.` }, { status: 403 });
  }

  if (draft.type === DraftType.COUNT) {
    const recorded = await recordCountDraft({ tenantId: auth.tenantId, userId: auth.userId, draftId });
    return NextResponse.json({ success: true, data: recorded });
  }

  const movement = await finalizeOperationDraft({
    tenantId: auth.tenantId,
    userId: auth.userId,
    draftId,
    targetLocationId: body.targetLocationId,
    sourceLocationId: body.sourceLocationId,
  });

  return NextResponse.json({ success: true, data: movement });
});

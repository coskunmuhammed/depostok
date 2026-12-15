import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import {
  createOperationDraft,
  addScanEventToDraft,
  undoLastScanEvent,
  getDraftDetails,
  listOpenDrafts,
  cancelDraft,
} from '@/lib/services/draft-service';

export const GET = apiRoute('STOCK_VIEW', async (request, auth) => {
  const draftId = request.nextUrl.searchParams.get('id');

  if (!draftId) {
    const drafts = await listOpenDrafts(auth.tenantId, auth.userId);
    return NextResponse.json({ success: true, data: drafts });
  }

  const draft = await getDraftDetails(auth.tenantId, draftId);
  return NextResponse.json({ success: true, data: draft });
});

export const POST = apiRoute('STOCK_VIEW', async (request, auth) => {
  const body = await request.json();
  const action = body.action || 'CREATE_DRAFT';

  if (action === 'CREATE_DRAFT') {
    // Every scan of a count draft ends up in a count session, so opening one is counting work.
    if (body.type === 'COUNT' && !auth.roles.includes('ADMIN') && !auth.permissions.includes('COUNT_SCAN')) {
      return NextResponse.json({ error: "Bu işlem için 'COUNT_SCAN' yetkisi gereklidir." }, { status: 403 });
    }
    const draft = await createOperationDraft({
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: body.type,
      branchId: body.branchId,
      warehouseId: body.warehouseId,
      notes: body.notes,
      idempotencyKey: body.idempotencyKey,
      countSessionId: typeof body.countSessionId === 'string' ? body.countSessionId : undefined,
      shelf: typeof body.shelf === 'string' ? body.shelf : undefined,
    });
    return NextResponse.json({ success: true, data: draft });
  }

  if (action === 'ADD_SCAN') {
    const scan = await addScanEventToDraft({
      tenantId: auth.tenantId,
      userId: auth.userId,
      draftId: body.draftId,
      barcode: body.barcode,
      locationId: body.locationId,
    });
    return NextResponse.json({ success: true, data: scan });
  }

  if (action === 'UNDO_LAST') {
    const undoneScan = await undoLastScanEvent(auth.tenantId, auth.userId, body.draftId);
    return NextResponse.json({ success: true, data: undoneScan });
  }

  return NextResponse.json({ error: 'Geçersiz action parametresi.' }, { status: 400 });
});

export const DELETE = apiRoute('STOCK_VIEW', async (request, auth) => {
  const draftId = request.nextUrl.searchParams.get('id');
  if (!draftId) {
    return NextResponse.json({ error: 'id parametresi gereklidir.' }, { status: 400 });
  }
  await cancelDraft(auth.tenantId, auth.userId, draftId);
  return NextResponse.json({ success: true });
});

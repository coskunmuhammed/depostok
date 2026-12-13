import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import {
  calculateReplenishmentSuggestions,
  createDraftTransferFromReplenishment,
} from '@/lib/services/replenishment-service';

export const GET = apiRoute('REPLENISHMENT_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get('branchId');
  const warehouseId = searchParams.get('warehouseId') || undefined;

  if (!branchId) {
    return NextResponse.json({ success: false, error: 'branchId zorunludur' }, { status: 400 });
  }

  const suggestions = await calculateReplenishmentSuggestions(auth, branchId, warehouseId);

  return NextResponse.json({ success: true, data: suggestions });
});

export const POST = apiRoute('REPLENISHMENT_CREATE', async (req, auth) => {
  const body = await req.json();

  const movement = await createDraftTransferFromReplenishment(auth, body);

  return NextResponse.json({ success: true, data: movement });
});

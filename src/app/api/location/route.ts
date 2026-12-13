import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createShelfLocation, listLocationsByWarehouse } from '@/lib/services/location-service';

export const GET = apiRoute('STOCK_VIEW', async (request, auth) => {
  const warehouseId = request.nextUrl.searchParams.get('warehouseId');
  if (!warehouseId) {
    return NextResponse.json({ error: 'warehouseId parametresi gereklidir.' }, { status: 400 });
  }
  const locations = await listLocationsByWarehouse(auth.tenantId, warehouseId);
  return NextResponse.json({ success: true, data: locations });
});

export const POST = apiRoute('STOCK_VIEW', async (request, auth) => {
  const body = await request.json();
  const location = await createShelfLocation({
    tenantId: auth.tenantId,
    userId: auth.userId,
    warehouseId: body.warehouseId,
    zone: body.zone,
    aisle: body.aisle,
    rack: body.rack,
    shelf: body.shelf,
    bin: body.bin,
    barcode: body.barcode,
  });
  return NextResponse.json({ success: true, data: location });
});

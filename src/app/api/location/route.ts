import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { createShelfLocation, listLocationsByWarehouse } from '@/lib/services/location-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_VIEW');
    const warehouseId = request.nextUrl.searchParams.get('warehouseId');
    if (!warehouseId) {
      return NextResponse.json({ error: 'warehouseId parametresi gereklidir.' }, { status: 400 });
    }
    const locations = await listLocationsByWarehouse(auth.tenantId, warehouseId);
    return NextResponse.json({ success: true, data: locations });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_VIEW');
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}

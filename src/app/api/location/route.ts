import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { z } from 'zod';
import { createShelfLocation, listLocationsByWarehouse } from '@/lib/services/location-service';

const part = z
  .string({ required_error: 'Bölge, koridor, raf ve kat zorunludur.' })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,10}$/, 'Raf kodu parçaları harf ve rakamdan oluşmalıdır.');
const schema = z.object({
  warehouseId: z.string({ required_error: 'Depo seçin.' }),
  zone: part,
  aisle: part,
  rack: part,
  shelf: part,
  bin: part.optional().or(z.literal('').transform(() => undefined)),
  barcode: z.string().trim().max(48).optional().transform((v) => v || undefined),
  purpose: z.enum(['GENERAL', 'QUARANTINE'], { message: 'Raf türü normal ya da karantina olmalıdır.' }).default('GENERAL'),
});

export const GET = apiRoute('STOCK_VIEW', async (request, auth) => {
  const warehouseId = request.nextUrl.searchParams.get('warehouseId');
  if (!warehouseId) {
    return NextResponse.json({ error: 'warehouseId parametresi gereklidir.' }, { status: 400 });
  }
  const locations = await listLocationsByWarehouse(auth.tenantId, warehouseId);
  return NextResponse.json({ success: true, data: locations });
});

export const POST = apiRoute('SETTINGS_MANAGE', async (request, auth) => {
  const body = schema.parse(await request.json());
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
    purpose: body.purpose,
  });
  return NextResponse.json({ success: true, data: location });
});

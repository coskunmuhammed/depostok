import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiRoute } from '@/lib/api';
import { transferBetweenShelves } from '@/lib/services/mobile-transfer-service';

const transferSchema = z.object({
  barcode: z.string().trim().min(1, 'Ürün barkodu gereklidir.'),
  quantity: z.number().int().positive('Miktar 1 veya daha büyük olmalıdır.'),
  sourceShelf: z.string().trim().min(1, 'Kaynak raf gereklidir.'),
  targetShelf: z.string().trim().min(1, 'Hedef raf gereklidir.'),
  idempotencyKey: z.string().min(8).max(100),
});

export const POST = apiRoute('STOCK_TRANSFER', async (request, auth) => {
  const body = transferSchema.parse(await request.json());
  const data = await transferBetweenShelves({ tenantId: auth.tenantId, userId: auth.userId, ...body });
  return NextResponse.json({ success: true, data });
});

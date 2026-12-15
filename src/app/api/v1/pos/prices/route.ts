import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiRoute } from '@/lib/api';
import { getTillPrices } from '@/lib/services/pos-service';

const body = z.object({
  registerId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  variantIds: z.array(z.string().min(1)).min(1).max(500),
});

export const POST = apiRoute('RETAIL_POS_ACCESS', async (req, auth) => {
  const { registerId, customerId, variantIds } = body.parse(await req.json());
  const prices = await getTillPrices(auth, registerId, customerId, variantIds);
  return NextResponse.json({ success: true, data: prices });
});

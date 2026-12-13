import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { resolveRetailPrice } from '@/lib/services/price-service';

export const POST = apiRoute('PRICE_VIEW', async (req, auth) => {
  const { tenantId } = auth;
  const body = await req.json();

  const result = await resolveRetailPrice({
    tenantId,
    variantId: body.variantId,
    branchId: body.branchId,
    customerId: body.customerId,
    customerGroupId: body.customerGroupId,
    date: body.date ? new Date(body.date) : undefined,
  });

  return NextResponse.json({ success: true, data: result });
});

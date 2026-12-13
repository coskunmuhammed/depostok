import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { simulateDualRegisterConcurrency } from '@/lib/services/pos-test-lab-service';

export const POST = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  const { tenantId } = auth;
  const body = await req.json();

  if (!body.variantId) {
    return NextResponse.json({ success: false, error: 'variantId zorunludur' }, { status: 400 });
  }

  const result = await simulateDualRegisterConcurrency(tenantId, body.variantId);

  return NextResponse.json({ success: true, data: result });
});

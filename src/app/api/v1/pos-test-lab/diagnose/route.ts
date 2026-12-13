import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { diagnoseBarcode } from '@/lib/services/pos-test-lab-service';

export const POST = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  const { tenantId } = auth;
  const body = await req.json();

  const diagnosis = await diagnoseBarcode(tenantId, body.barcode);

  return NextResponse.json({ success: true, data: diagnosis });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { generateTestReceiptPreview } from '@/lib/services/pos-test-lab-service';

export const POST = apiRoute('POS_TEST_LAB_ACCESS', async (req) => {
  const body = await req.json();
  const result = generateTestReceiptPreview(body.width || '80mm', body.saleData);
  return NextResponse.json({ success: true, data: result });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { testPaymentCalculation } from '@/lib/services/pos-test-lab-service';

export const POST = apiRoute('POS_TEST_LAB_ACCESS', async (req) => {
  const body = await req.json();
  const result = testPaymentCalculation(body);
  return NextResponse.json({ success: true, data: result });
});

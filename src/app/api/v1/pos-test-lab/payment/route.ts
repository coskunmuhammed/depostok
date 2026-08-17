import { NextRequest, NextResponse } from 'next/server';
import { testPaymentCalculation } from '@/lib/services/pos-test-lab-service';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = testPaymentCalculation(body);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

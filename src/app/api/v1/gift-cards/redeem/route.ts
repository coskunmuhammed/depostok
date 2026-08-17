import { NextRequest, NextResponse } from 'next/server';
import { redeemGiftCard } from '@/lib/services/gift-card-service';

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'CASHIER').split(',');

    const body = await req.json();

    const auth = {
      userId,
      tenantId,
      name: 'Cashier',
      email: 'cashier@didim.com',
      roles,
      permissions: ['GIFT_CARD_REDEEM'],
    };

    const result = await redeemGiftCard(auth, body.code, body.amount, body.saleId);

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

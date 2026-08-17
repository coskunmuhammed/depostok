import { NextRequest, NextResponse } from 'next/server';
import { getOrCreateLoyaltyAccount, redeemLoyaltyPoints } from '@/lib/services/loyalty-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const { searchParams } = new URL(req.url);
    const customerId = searchParams.get('customerId');

    if (!customerId) {
      return NextResponse.json({ success: false, error: 'customerId zorunludur' }, { status: 400 });
    }

    const account = await getOrCreateLoyaltyAccount(tenantId, customerId);

    return NextResponse.json({ success: true, data: account });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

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

    const result = await redeemLoyaltyPoints(auth, body.customerId, body.pointsToRedeem, body.saleId);

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

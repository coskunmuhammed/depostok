import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { getOrCreateLoyaltyAccount, redeemLoyaltyPoints } from '@/lib/services/loyalty-service';

export const GET = apiRoute('LOYALTY_VIEW', async (req, auth) => {
  const { tenantId } = auth;
  const { searchParams } = new URL(req.url);
  const customerId = searchParams.get('customerId');

  if (!customerId) {
    return NextResponse.json({ success: false, error: 'customerId zorunludur' }, { status: 400 });
  }

  // The account's foreign key is checked past row level security, so another tenant's customer would be accepted.
  const customer = await prisma.customer.findFirst({ where: { id: customerId, tenantId }, select: { id: true } });
  if (!customer) {
    return NextResponse.json({ success: false, error: 'Müşteri bulunamadı.' }, { status: 404 });
  }

  const account = await getOrCreateLoyaltyAccount(tenantId, customerId);

  return NextResponse.json({ success: true, data: account });
});

export const POST = apiRoute('GIFT_CARD_REDEEM', async (req, auth) => {
  const body = await req.json();

  const result = await redeemLoyaltyPoints(auth, body.customerId, body.pointsToRedeem, body.saleId);

  return NextResponse.json({ success: true, data: result });
});

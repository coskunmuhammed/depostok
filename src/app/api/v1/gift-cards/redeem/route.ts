import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { redeemGiftCard } from '@/lib/services/gift-card-service';

export const POST = apiRoute('GIFT_CARD_REDEEM', async (req, auth) => {
  const body = await req.json();

  const result = await redeemGiftCard(auth, body.code, body.amount, body.saleId);

  return NextResponse.json({ success: true, data: result });
});

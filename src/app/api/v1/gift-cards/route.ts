import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AuthError } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';
import { issueGiftCard } from '@/lib/services/gift-card-service';

export const GET = apiRoute('GIFT_CARD_REDEEM', async (req, auth) => {
  const { tenantId } = auth;
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code');

  if (code) {
    const card = await prisma.giftCard.findFirst({
      where: { code, tenantId },
      include: { customer: true, transactions: true },
    });
    return NextResponse.json({ success: true, data: card });
  }

  // A till looks up the card in front of it; the whole list would hand out every code and its balance.
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('GIFT_CARD_ISSUE')) {
    throw new AuthError("Bu işlem için 'GIFT_CARD_ISSUE' yetkisi gereklidir.", 403);
  }

  const cards = await prisma.giftCard.findMany({
    where: { tenantId },
    include: { customer: true },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: cards });
});

export const POST = apiRoute('GIFT_CARD_ISSUE', async (req, auth) => {
  const body = await req.json();

  const card = await issueGiftCard(auth, body);

  return NextResponse.json({ success: true, data: card });
});

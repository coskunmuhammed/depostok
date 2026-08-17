import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { issueGiftCard } from '@/lib/services/gift-card-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const { searchParams } = new URL(req.url);
    const code = searchParams.get('code');

    if (code) {
      const card = await prisma.giftCard.findUnique({
        where: { code },
        include: { customer: true, transactions: true },
      });
      return NextResponse.json({ success: true, data: card });
    }

    const cards = await prisma.giftCard.findMany({
      where: { tenantId },
      include: { customer: true },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: cards });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'ADMIN').split(',');

    const body = await req.json();

    const auth = {
      userId,
      tenantId,
      name: 'Admin',
      email: 'admin@didim.com',
      roles,
      permissions: ['GIFT_CARD_ISSUE'],
    };

    const card = await issueGiftCard(auth, body);

    return NextResponse.json({ success: true, data: card });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { createPriceList } from '@/lib/services/price-service';

export const GET = apiRoute('PRICE_LIST_VIEW', async (req, auth) => {
  const { tenantId } = auth;
  const priceLists = await prisma.priceList.findMany({
    where: { tenantId },
    include: {
      branch: { select: { id: true, name: true, code: true } },
      customerGroup: { select: { id: true, name: true, code: true } },
      items: {
        include: { variant: { include: { product: { select: { name: true } } } } },
      },
    },
    orderBy: { priority: 'desc' },
  });

  return NextResponse.json({ success: true, data: priceLists });
});

export const POST = apiRoute('PRICE_LIST_MANAGE', async (req, auth) => {
  const body = await req.json();

  const priceList = await createPriceList(auth, body);

  return NextResponse.json({ success: true, data: priceList });
});

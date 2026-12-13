import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';

export const GET = apiRoute('RETAIL_CUSTOMER_VIEW', async (req, auth) => {
  const { tenantId } = auth;
  const groups = await prisma.customerGroup.findMany({
    where: { tenantId },
    include: {
      _count: { select: { customers: true } },
    },
  });

  return NextResponse.json({ success: true, data: groups });
});

export const POST = apiRoute('CUSTOMER_GROUP_MANAGE', async (req, auth) => {
  const { tenantId } = auth;
  const body = await req.json();

  const group = await prisma.customerGroup.create({
    data: {
      tenantId,
      name: body.name,
      code: body.code,
      discountPolicy: body.discountPolicy || null,
      priceListId: body.priceListId || null,
    },
  });

  return NextResponse.json({ success: true, data: group });
});

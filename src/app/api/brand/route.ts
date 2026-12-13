import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createBrand } from '@/lib/services/category-brand-service';
import { prisma } from '@/lib/prisma';

export const GET = apiRoute('PRODUCT_VIEW', async (request, auth) => {
  const brands = await prisma.brand.findMany({
    where: { tenantId: auth.tenantId },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json({ success: true, data: brands });
});

export const POST = apiRoute('PRODUCT_CREATE', async (request, auth) => {
  const body = await request.json();
  const brand = await createBrand({
    tenantId: auth.tenantId,
    userId: auth.userId,
    name: body.name,
  });
  return NextResponse.json({ success: true, data: brand });
});

import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createCategory, deleteCategory } from '@/lib/services/category-brand-service';
import { prisma } from '@/lib/prisma';

export const GET = apiRoute('PRODUCT_VIEW', async (request, auth) => {
  const categories = await prisma.category.findMany({
    where: { tenantId: auth.tenantId },
    include: { subs: true },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json({ success: true, data: categories });
});

export const POST = apiRoute('PRODUCT_CREATE', async (request, auth) => {
  const body = await request.json();
  const category = await createCategory({
    tenantId: auth.tenantId,
    userId: auth.userId,
    name: body.name,
    code: body.code,
    parentId: body.parentId,
  });
  return NextResponse.json({ success: true, data: category });
});

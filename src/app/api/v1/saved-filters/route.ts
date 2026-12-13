import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';

export const GET = apiRoute(null, async (req, authCtx) => {
  const { searchParams } = new URL(req.url);
  const pageKey = searchParams.get('pageKey');

  if (!pageKey) {
    return NextResponse.json({ success: false, error: 'pageKey is required' }, { status: 400 });
  }

  const filters = await prisma.savedFilter.findMany({
    where: {
      tenantId: authCtx.tenantId,
      userId: authCtx.userId,
      pageKey,
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: filters });
});

export const POST = apiRoute(null, async (req, authCtx) => {
  const body = await req.json();
  const { pageKey, name, filters, sorting, visibleColumns, isDefault } = body;

  const saved = await prisma.savedFilter.upsert({
    where: {
      tenantId_userId_pageKey_name: {
        tenantId: authCtx.tenantId,
        userId: authCtx.userId,
        pageKey,
        name,
      },
    },
    update: {
      filters,
      sorting,
      visibleColumns,
      isDefault: !!isDefault,
    },
    create: {
      tenantId: authCtx.tenantId,
      userId: authCtx.userId,
      pageKey,
      name,
      filters,
      sorting,
      visibleColumns,
      isDefault: !!isDefault,
    },
  });

  return NextResponse.json({ success: true, data: saved });
});

export const DELETE = apiRoute(null, async (req, authCtx) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ success: false, error: 'id is required' }, { status: 400 });
  }

  await prisma.savedFilter.deleteMany({
    where: {
      id,
      tenantId: authCtx.tenantId,
      userId: authCtx.userId,
    },
  });

  return NextResponse.json({ success: true, message: 'Saved filter deleted' });
});

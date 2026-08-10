import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

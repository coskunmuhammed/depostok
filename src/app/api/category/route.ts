import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { createCategory, deleteCategory } from '@/lib/services/category-brand-service';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_VIEW');
    const categories = await prisma.category.findMany({
      where: { tenantId: auth.tenantId },
      include: { subs: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ success: true, data: categories });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_CREATE');
    const body = await request.json();
    const category = await createCategory({
      tenantId: auth.tenantId,
      userId: auth.userId,
      name: body.name,
      code: body.code,
      parentId: body.parentId,
    });
    return NextResponse.json({ success: true, data: category });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}

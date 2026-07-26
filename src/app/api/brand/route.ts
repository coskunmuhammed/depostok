import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { createBrand } from '@/lib/services/category-brand-service';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_VIEW');
    const brands = await prisma.brand.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ success: true, data: brands });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_CREATE');
    const body = await request.json();
    const brand = await createBrand({
      tenantId: auth.tenantId,
      userId: auth.userId,
      name: body.name,
    });
    return NextResponse.json({ success: true, data: brand });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const groups = await prisma.customerGroup.findMany({
      where: { tenantId },
      include: {
        _count: { select: { customers: true } },
      },
    });

    return NextResponse.json({ success: true, data: groups });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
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
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

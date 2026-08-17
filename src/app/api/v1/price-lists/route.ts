import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createPriceList } from '@/lib/services/price-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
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
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['PRICE_LIST_MANAGE'],
    };

    const priceList = await createPriceList(auth, body);

    return NextResponse.json({ success: true, data: priceList });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

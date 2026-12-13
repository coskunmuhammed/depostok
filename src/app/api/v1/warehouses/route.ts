import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_VIEW');
    const warehouses = await prisma.warehouse.findMany({
      where: { tenantId: auth.tenantId },
      include: { locations: { orderBy: { code: 'asc' } } },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ success: true, data: warehouses });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

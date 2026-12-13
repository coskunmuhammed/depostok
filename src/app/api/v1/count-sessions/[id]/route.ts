import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthContext(request, 'COUNT_SCAN');
    const { id } = await params;
    const session = await prisma.countSession.findFirst({
      where: { id, tenantId: auth.tenantId },
      include: {
        warehouse: true,
        items: {
          include: { location: true, variant: { include: { product: true } } },
          orderBy: [{ location: { code: 'asc' } }, { variant: { variantSku: 'asc' } }],
        },
      },
    });
    if (!session) {
      return NextResponse.json({ error: 'Sayım oturumu bulunamadı.' }, { status: 404 });
    }

    const hidden = session.isBlindCount && session.status === 'IN_PROGRESS';
    const items = session.items.map((item) => ({
      id: item.id,
      productName: item.variant.product.name,
      variantSku: item.variant.variantSku,
      color: item.variant.color,
      size: item.variant.size,
      locationCode: item.location.code,
      expectedQuantity: hidden ? null : item.expectedQuantity,
      countedQuantity: item.scannedByUserId ? item.countedQuantity : null,
    }));

    return NextResponse.json({ success: true, data: { ...session, items } });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

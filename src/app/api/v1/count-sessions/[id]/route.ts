import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';

export const GET = apiRoute('COUNT_SCAN', async (request, auth, { params }: { params: Promise<{ id: string }> }) => {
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
});

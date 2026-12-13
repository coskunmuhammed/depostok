import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';

export const GET = apiRoute('STOCK_VIEW', async (request, auth) => {
  const searchParams = request.nextUrl.searchParams;

  const warehouseId = searchParams.get('warehouseId');
  const variantId = searchParams.get('variantId');

  const where: any = { tenantId: auth.tenantId };
  // A balance carries no warehouse of its own; it belongs to the warehouse of its shelf.
  if (warehouseId) where.location = { warehouseId };
  if (variantId) where.variantId = variantId;

  const balances = await prisma.stockBalance.findMany({
    where,
    include: {
      location: {
        include: { warehouse: true },
      },
      variant: {
        include: { product: true, barcodes: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: balances });
});

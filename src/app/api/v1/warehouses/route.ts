import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { createWarehouseDefinition } from '@/lib/services/organization-service';

export const GET = apiRoute('STOCK_VIEW', async (_request, auth) => {
  const warehouses = await prisma.warehouse.findMany({
    where: { tenantId: auth.tenantId },
    include: { locations: { orderBy: { code: 'asc' } } },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json({ success: true, data: warehouses });
});

export const POST = apiRoute('SETTINGS_MANAGE', async (request, auth) =>
  NextResponse.json({ success: true, data: await createWarehouseDefinition(auth, await request.json()) })
);

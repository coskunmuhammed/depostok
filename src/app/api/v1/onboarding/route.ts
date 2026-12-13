import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';

/** How far the store's setup has got, counted from the records themselves. */
export const GET = apiRoute('SETTINGS_MANAGE', async (_request, auth) => {
  const where = { tenantId: auth.tenantId };
  const [companies, branches, warehouses, locations, registers, users, pins, variants, stocked] = await Promise.all([
    prisma.company.count({ where }),
    prisma.branch.count({ where }),
    prisma.warehouse.count({ where }),
    prisma.location.count({ where }),
    prisma.cashRegister.count({ where }),
    prisma.user.count({ where: { ...where, status: 'ACTIVE' } }),
    prisma.user.count({ where: { ...where, status: 'ACTIVE', pinHash: { not: null } } }),
    prisma.productVariant.count({ where: { ...where, product: { isDeleted: false } } }),
    prisma.stockBalance.count({ where: { ...where, quantity: { gt: 0 } } }),
  ]);
  return NextResponse.json({
    success: true,
    data: { companies, branches, warehouses, locations, registers, users, pins, variants, stocked },
  });
});

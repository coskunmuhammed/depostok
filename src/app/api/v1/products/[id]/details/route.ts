import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import type { PermissionCode } from '@/lib/permissions';
import { canViewCost, movementLineFor } from '@/lib/cost-visibility';

export const GET = apiRoute('PRODUCT_VIEW', async (req, authCtx, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const can = (code: PermissionCode) => authCtx.roles.includes('ADMIN') || authCtx.permissions.includes(code);
  const { searchParams } = new URL(req.url);
  const tab = searchParams.get('tab') || 'general';

  const product = await prisma.product.findFirst({
    where: { id, tenantId: authCtx.tenantId, isDeleted: false },
    include: {
      brand: true,
      category: true,
      supplier: true,
    },
  });

  if (!product) {
    return NextResponse.json({ success: false, error: 'Ürün bulunamadı.' }, { status: 404 });
  }

  const canViewPrices = can('PRICE_VIEW');

  if (tab === 'general') {
    return NextResponse.json({
      success: true,
      data: {
        product: {
          ...product,
          purchasePrice: canViewCost(authCtx) ? product.purchasePrice : null,
          salePrice: canViewPrices ? product.salePrice : null,
        },
      },
    });
  }

  if (tab === 'variants') {
    const variants = await prisma.productVariant.findMany({
      where: { productId: id, tenantId: authCtx.tenantId },
      include: {
        barcodes: true,
        stockBalances: { include: { location: true } },
      },
    });

    return NextResponse.json({
      success: true,
      data: { variants },
    });
  }

  if (tab === 'barcodes') {
    const barcodes = await prisma.barcode.findMany({
      where: {
        tenantId: authCtx.tenantId,
        variant: { productId: id },
      },
      include: { variant: true },
    });
    return NextResponse.json({ success: true, data: { barcodes } });
  }

  if (tab === 'stock') {
    const balances = await prisma.stockBalance.findMany({
      where: {
        tenantId: authCtx.tenantId,
        variant: { productId: id },
      },
      include: {
        location: { include: { warehouse: true } },
        variant: true,
      },
    });
    return NextResponse.json({ success: true, data: { balances } });
  }

  if (tab === 'history') {
    const movements = await prisma.stockMovementItem.findMany({
      where: {
        tenantId: authCtx.tenantId,
        variant: { productId: id },
      },
      include: {
        movement: { include: { createdBy: { select: { name: true } } } },
        variant: true,
      },
      orderBy: { movement: { createdAt: 'desc' } },
      take: 50,
    });
    return NextResponse.json({
      success: true,
      data: { movements: movements.map((line) => movementLineFor(authCtx, line.movement.type, line)) },
    });
  }

  if (tab === 'audit') {
    if (!can('AUDIT_LOG_VIEW')) {
      return NextResponse.json({ success: false, error: "Bu sekme için 'Denetim kayıtlarını görme' yetkisi gereklidir." }, { status: 403 });
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: { tenantId: authCtx.tenantId, entityId: id },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({ success: true, data: { auditLogs } });
  }

  return NextResponse.json({ success: true, data: { product } });
});

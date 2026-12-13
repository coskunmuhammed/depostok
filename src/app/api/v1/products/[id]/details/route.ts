import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';
import { hasPermission } from '@/lib/permissions';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCtx = await getAuthContext(req);
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get('tab') || 'general';

    if (!hasPermission('PRODUCT_VIEW', authCtx.roles)) {
      return NextResponse.json({ success: false, error: 'PRODUCT_VIEW permission required' }, { status: 403 });
    }

    const product = await prisma.product.findFirst({
      where: { id, tenantId: authCtx.tenantId, isDeleted: false },
      include: {
        brand: true,
        category: true,
        supplier: true,
      },
    });

    if (!product) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    const canViewPrices = hasPermission('PRICE_VIEW', authCtx.roles);

    if (tab === 'general') {
      return NextResponse.json({
        success: true,
        data: {
          product: {
            ...product,
            purchasePrice: canViewPrices ? product.purchasePrice : null,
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
      return NextResponse.json({ success: true, data: { movements } });
    }

    if (tab === 'audit') {
      if (!hasPermission('AUDIT_LOG_VIEW', authCtx.roles)) {
        return NextResponse.json({ success: false, error: 'AUDIT_LOG_VIEW permission required' }, { status: 403 });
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

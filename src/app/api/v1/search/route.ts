import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { prisma } from '@/lib/prisma';
import { hasPermission } from '@/lib/permissions';

export async function GET(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q')?.trim() || '';

    if (q.length < 2) {
      return NextResponse.json({ success: true, data: [] });
    }

    const canViewPrices = hasPermission('PRICE_VIEW', authCtx.roles);

    // Search across multiple entities in parallel with tenant isolation
    const [
      products,
      variants,
      barcodes,
      suppliers,
      purchaseOrders,
      goodsReceipts,
      locations,
    ] = await Promise.all([
      // Products
      prisma.product.findMany({
        where: {
          tenantId: authCtx.tenantId,
          isDeleted: false,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { mainSku: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
      }),

      // Variants
      prisma.productVariant.findMany({
        where: {
          tenantId: authCtx.tenantId,
          product: { isDeleted: false },
          variantSku: { contains: q, mode: 'insensitive' },
        },
        include: { product: true },
        take: 5,
      }),

      // Barcodes
      prisma.barcode.findMany({
        where: {
          tenantId: authCtx.tenantId,
          code: { contains: q, mode: 'insensitive' },
        },
        include: { variant: { include: { product: true } } },
        take: 5,
      }),

      // Suppliers
      prisma.supplier.findMany({
        where: {
          tenantId: authCtx.tenantId,
          OR: [
            { company: { contains: q, mode: 'insensitive' } },
            { contact: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
      }),

      // Purchase Orders
      prisma.purchaseOrder.findMany({
        where: {
          tenantId: authCtx.tenantId,
          orderNumber: { contains: q, mode: 'insensitive' },
        },
        include: { supplier: true },
        take: 5,
      }),

      // Goods Receipts
      prisma.goodsReceipt.findMany({
        where: {
          tenantId: authCtx.tenantId,
          OR: [
            { receiptNumber: { contains: q, mode: 'insensitive' } },
            { deliveryNoteNumber: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
      }),

      // Locations
      prisma.location.findMany({
        where: {
          tenantId: authCtx.tenantId,
          OR: [
            { code: { contains: q, mode: 'insensitive' } },
            { barcode: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
      }),
    ]);

    const results: any[] = [];

    products.forEach((p) => {
      results.push({
        id: `prd-${p.id}`,
        category: 'Ürün',
        title: p.name,
        subtitle: `SKU: ${p.mainSku}` + (canViewPrices ? ` • Fiyat: ${p.salePrice} ₺` : ''),
        entityType: 'Product',
        entityId: p.id,
        linkHref: `/products?search=${encodeURIComponent(p.mainSku)}`,
      });
    });

    variants.forEach((v) => {
      results.push({
        id: `var-${v.id}`,
        category: 'Varyant',
        title: `${v.product.name} (${v.color} / ${v.size})`,
        subtitle: `Varyant SKU: ${v.variantSku}`,
        entityType: 'ProductVariant',
        entityId: v.id,
        linkHref: `/stock-control?search=${encodeURIComponent(v.variantSku)}`,
      });
    });

    barcodes.forEach((b) => {
      results.push({
        id: `bar-${b.id}`,
        category: 'Barkod',
        title: `Barkod: ${b.code}`,
        subtitle: `${b.variant.product.name} (${b.variant.size} / ${b.variant.color})`,
        entityType: 'Barcode',
        entityId: b.id,
        linkHref: `/stock-control?search=${encodeURIComponent(b.code)}`,
      });
    });

    suppliers.forEach((s) => {
      results.push({
        id: `sup-${s.id}`,
        category: 'Tedarikçi',
        title: s.company,
        subtitle: s.contact ? `İletişim: ${s.contact}` : 'Tedarikçi Firma',
        entityType: 'Supplier',
        entityId: s.id,
        linkHref: `/suppliers?search=${encodeURIComponent(s.company)}`,
      });
    });

    purchaseOrders.forEach((po) => {
      results.push({
        id: `po-${po.id}`,
        category: 'Satın Alma',
        title: `Sipariş: ${po.orderNumber}`,
        subtitle: `Tedarikçi: ${po.supplier.company}`,
        entityType: 'PurchaseOrder',
        entityId: po.id,
        linkHref: `/purchase-orders?search=${encodeURIComponent(po.orderNumber)}`,
      });
    });

    goodsReceipts.forEach((gr) => {
      results.push({
        id: `grn-${gr.id}`,
        category: 'Mal Kabul',
        title: `Kabul: ${gr.receiptNumber}`,
        subtitle: `İrsaliye No: ${gr.deliveryNoteNumber}`,
        entityType: 'GoodsReceipt',
        entityId: gr.id,
        linkHref: `/goods-receipts?search=${encodeURIComponent(gr.receiptNumber)}`,
      });
    });

    locations.forEach((l) => {
      results.push({
        id: `loc-${l.id}`,
        category: 'Raf / Lokasyon',
        title: `Raf Kodu: ${l.code}`,
        subtitle: `Lokasyon Barkodu: ${l.barcode}`,
        entityType: 'Location',
        entityId: l.id,
        linkHref: `/stock-control?search=${encodeURIComponent(l.code)}`,
      });
    });

    return NextResponse.json({ success: true, data: results });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Search failed' },
      { status: 500 }
    );
  }
}

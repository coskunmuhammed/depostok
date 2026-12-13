import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { calculateSmartStockAlerts } from '@/lib/services/stock-alert-service';

// Intent: the smart stock recommendation engine creates notifications, and a repeat of the same
// alert is not duplicated. A variant above its critical level but, with open orders, at or below its
// reorder point is announced too.
describe('Smart stock engine notifications', () => {
  const tenantId = `tenant_stock_notify_${Date.now()}`;
  let lowVariantId: string;
  let emptyVariantId: string;
  let reorderVariantId: string;

  beforeAll(async () => {
    await prisma.tenant.create({ data: { id: tenantId, name: 'Didim Bildirim Tenant', code: `SN_${Date.now()}` } });
    const company = await prisma.company.create({ data: { tenantId, name: 'Didim Kıyı' } });
    const branch = await prisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Didim Mağaza', code: 'BR-DIDIM' },
    });
    const warehouse = await prisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Didim Depo', code: 'WH-DIDIM' },
    });
    const location = await prisma.location.create({
      data: {
        tenantId, warehouseId: warehouse.id, zone: 'A', aisle: '01', rack: '01', shelf: '01',
        code: 'A-01-01-01', barcode: 'LOC-A-01-01-01',
      },
    });
    const product = await prisma.product.create({
      data: {
        tenantId, name: 'Keten Gömlek', mainSku: 'GML-001',
        purchasePrice: 300, salePrice: 750, criticalStockLevel: 5,
      },
    });
    const addVariant = async (size: string, quantity: number) => {
      const variant = await prisma.productVariant.create({
        data: { tenantId, productId: product.id, variantSku: `GML-001-${size}`, size, color: 'Beyaz' },
      });
      await prisma.stockBalance.create({ data: { tenantId, locationId: location.id, variantId: variant.id, quantity } });
      return variant.id;
    };
    lowVariantId = await addVariant('S', 2);
    emptyVariantId = await addVariant('M', 0);
    await addVariant('L', 40); // healthy: reported only as dead stock

    // 30 sold in 30 days: 1 a day, so the reorder point is 7 days of sales plus the critical level, 12.
    reorderVariantId = await addVariant('XL', 8);
    const orderedVariantId = await addVariant('XXL', 8); // 8 on hand and 10 on order: above the point
    const user = await prisma.user.create({
      data: { tenantId, name: 'Satın Alma', email: `satinalma_${Date.now()}@didim.com`, passwordHash: 'x' },
    });
    await prisma.stockMovement.create({
      data: {
        tenantId, movementNumber: 'SM-SATIS-1', type: 'SATIS', createdById: user.id,
        items: {
          create: [reorderVariantId, orderedVariantId].map((variantId) => ({ tenantId, variantId, quantity: 30 })),
        },
      },
    });
    const supplier = await prisma.supplier.create({ data: { tenantId, company: 'Ege Tekstil' } });
    await prisma.purchaseOrder.create({
      data: {
        tenantId, orderNumber: 'PO-1', supplierId: supplier.id, status: 'SENT',
        subtotal: 3000, vatAmount: 600, totalAmount: 3600,
        items: {
          create: {
            tenantId, variantId: orderedVariantId, orderedQuantity: 10,
            unitCost: 300, vatAmount: 600, lineTotal: 3600,
          },
        },
      },
    });
  });

  afterAll(async () => {
    // The triggers protect completed movements, and the purchase order one silently cancels any delete.
    const triggers = async (state: 'DISABLE' | 'ENABLE') => {
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ${state} TRIGGER USER`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" ${state} TRIGGER USER`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "PurchaseOrder" ${state} TRIGGER USER`);
    };
    await triggers('DISABLE');
    try {
      await prisma.stockMovement.deleteMany({ where: { tenantId } });
      await prisma.purchaseOrder.deleteMany({ where: { tenantId } }); // its supplier cannot go first
      await prisma.tenant.delete({ where: { id: tenantId } });
    } finally {
      // Left off, they would stay off for every test file that runs after this one.
      await triggers('ENABLE');
    }
    await prisma.$disconnect();
  });

  const stored = () =>
    prisma.notification.findMany({
      where: { tenantId },
      orderBy: { title: 'asc' },
      select: { entityId: true, type: true, title: true, severity: true, isRead: true },
    });

  it('writes one unread notification per critical or reorder-due variant, however often and concurrently it runs', async () => {
    await Promise.all([1, 2, 3, 4, 5].map(() => calculateSmartStockAlerts(tenantId)));
    await calculateSmartStockAlerts(tenantId);

    expect(await stored()).toEqual([
      { entityId: lowVariantId, type: 'CRITICAL_STOCK', title: 'DÜŞÜK STOK UYARISI', severity: 'WARNING', isRead: false },
      { entityId: emptyVariantId, type: 'CRITICAL_STOCK', title: 'STOK TÜKENDİ', severity: 'CRITICAL', isRead: false },
      { entityId: reorderVariantId, type: 'REORDER_RECOMMENDED', title: 'YENİDEN SİPARİŞ ÖNERİSİ', severity: 'WARNING', isRead: false },
    ]);
  });
});

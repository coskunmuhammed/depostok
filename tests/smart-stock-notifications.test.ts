import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { calculateSmartStockAlerts } from '@/lib/services/stock-alert-service';

// Intent: the smart stock recommendation engine creates notifications, and a repeat of the same
// alert is not duplicated. A variant above its critical level but, with open orders, at or below its
// reorder point is announced too, with a quantity that lifts it a week of sales above that point.
// A variant that recovers and drops again is announced again. Moving stock from the warehouse to a
// shop is not a sale.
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
    await prisma.stockMovement.create({
      data: {
        tenantId, movementNumber: 'SM-TRANSFER-1', type: 'DEPO_TO_MAGAZA', createdById: user.id,
        items: { create: { tenantId, variantId: reorderVariantId, quantity: 30 } },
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
    // Point 12 plus 7 sold in a week is 19; 8 are on hand.
    const reorder = await prisma.notification.findFirstOrThrow({ where: { tenantId, entityId: reorderVariantId } });
    expect(reorder.message).toContain('Yeniden sipariş önerisi: 11 adet.');
  });

  it('announces a variant again after its stock recovered and dropped once more', async () => {
    const setStock = (quantity: number) =>
      prisma.stockBalance.updateMany({ where: { tenantId, variantId: lowVariantId }, data: { quantity } });
    const announced = () => prisma.notification.count({ where: { tenantId, entityId: lowVariantId } });

    await calculateSmartStockAlerts(tenantId);
    await setStock(40);
    await calculateSmartStockAlerts(tenantId);
    expect(await announced()).toBe(1); // recovering keeps the old notification and adds none

    await setStock(2);
    await calculateSmartStockAlerts(tenantId);
    await calculateSmartStockAlerts(tenantId);
    expect(await announced()).toBe(2);
  });
});

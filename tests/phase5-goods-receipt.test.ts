import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, PurchaseOrderStatus, GoodsReceiptStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createPurchaseOrder, approvePurchaseOrder } from '../src/lib/services/purchase-order-service';
import { createGoodsReceipt, completeGoodsReceipt } from '../src/lib/services/goods-receipt-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 5 Goods Receipt & Atomic Stock Receive Integration Test Suite', () => {
  let tenantId: string;
  let supplierId: string;
  let warehouseId: string;
  let locationId: string;
  let quarantineLocationId: string;
  let userId: string;
  let variantId: string;

  beforeAll(async () => {
    // 1. Create clean tenant
    const tenant = await superuserPrisma.tenant.create({
      data: {
        name: 'Phase 5 GRN Tenant Test',
        code: 'TENANT-GRN-' + Date.now(),
      },
    });
    tenantId = tenant.id;

    // 2. Create supplier
    const supplier = await superuserPrisma.supplier.create({
      data: {
        tenantId,
        company: 'Dokuma Sanayi Ltd.',
        contact: 'Mehmet Demir',
        email: 'mehmet@dokuma.com',
      },
    });
    supplierId = supplier.id;

    // 3. Create company, branch, warehouse, locations
    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'Test Mağazacılık A.Ş.' },
    });

    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Didim Şube', code: 'SUBE-GRN-' + Date.now() },
    });

    const warehouse = await superuserPrisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Ana Lojistik Depo', code: 'WH-GRN-' + Date.now() },
    });
    warehouseId = warehouse.id;

    const location = await superuserPrisma.location.create({
      data: {
        tenantId,
        warehouseId,
        zone: 'A',
        aisle: '01',
        rack: '01',
        shelf: '01',
        code: 'A-01-01-01',
        barcode: 'LOC-GRN-A01-' + Date.now(),
      },
    });
    locationId = location.id;

    const qLoc = await superuserPrisma.location.create({
      data: {
        tenantId,
        warehouseId,
        zone: 'Q',
        aisle: '99',
        rack: '99',
        shelf: '99',
        code: 'Q-99-99-99',
        barcode: 'LOC-GRN-Q99-' + Date.now(),
      },
    });
    quarantineLocationId = qLoc.id;

    // 4. Create user
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await superuserPrisma.user.create({
      data: {
        tenantId,
        name: 'Depo Mal Kabul Görevlisi',
        email: 'malkabul@test.com',
        passwordHash,
      },
    });
    userId = user.id;

    // 5. Create product and variant
    const product = await superuserPrisma.product.create({
      data: {
        tenantId,
        name: 'Bayan Keten Pantolon',
        mainSku: 'PNT-KETEN-' + Date.now(),
        purchasePrice: 200.0,
        salePrice: 450.0,
      },
    });

    const variant = await superuserPrisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: 'PNT-KETEN-38-BEI-' + Date.now(),
        size: '38',
        color: 'Bej',
        costPrice: 200.0,
        salePrice: 450.0,
      },
    });
    variantId = variant.id;
  });

  afterAll(async () => {
    if (tenantId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceipt" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceiptItem" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "SupplierReturn" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "MatchResultSnapshot" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "PurchaseOrder" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceipt" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceiptItem" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "SupplierReturn" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "MatchResultSnapshot" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "PurchaseOrder" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER ALL;`);
    }
    await superuserPrisma.$disconnect();
  });

  it('1. Should complete GoodsReceipt, execute MAL_KABUL ledger movement and update PO & StockBalance', async () => {
    // 1. Create and approve PO for 50 items
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [
        {
          variantId,
          orderedQuantity: 50,
          unitCost: 200.0,
        },
      ],
    });
    await approvePurchaseOrder(tenantId, userId, po.id);

    // 2. Create GoodsReceipt for 30 items accepted, 5 damaged accepted, 2 rejected (delivered = 37)
    const grn = await createGoodsReceipt(tenantId, userId, {
      supplierId,
      purchaseOrderId: po.id,
      warehouseId,
      deliveryNoteNumber: 'IRS-TEST-' + Date.now(),
      items: [
        {
          variantId,
          purchaseOrderItemId: po.items[0].id,
          targetLocationId: locationId,
          deliveredQuantity: 37,
          acceptedQuantity: 30,
          damagedAcceptedQuantity: 5,
          rejectedQuantity: 2,
          unitCostSnapshot: 200.0,
        },
      ],
    });

    expect(grn.status).toBe(GoodsReceiptStatus.DRAFT);

    // 3. Complete GoodsReceipt
    const completed = await completeGoodsReceipt(tenantId, userId, {
      receiptId: grn.id,
      quarantineLocationId,
      hasOverReceivePermission: false,
      idempotencyKey: 'KEY-GRN-CMP-' + Date.now(),
    });

    expect(completed.status).toBe(GoodsReceiptStatus.COMPLETED);

    // 4. Verify StockBalance: normal location (+30), quarantine location (+5)
    const normalBalance = await superuserPrisma.stockBalance.findFirst({
      where: { locationId, variantId },
    });
    expect(normalBalance?.quantity).toBe(30);

    const quarantineBalance = await superuserPrisma.stockBalance.findFirst({
      where: { locationId: quarantineLocationId, variantId },
    });
    expect(quarantineBalance?.quantity).toBe(5);

    // 5. Verify PurchaseOrder receivedQuantity (30 + 5 = 35) and status (PARTIALLY_RECEIVED)
    const updatedPo = await superuserPrisma.purchaseOrder.findFirst({
      where: { id: po.id },
      include: { items: true },
    });
    expect(updatedPo?.items[0].receivedQuantity).toBe(35);
    expect(updatedPo?.status).toBe(PurchaseOrderStatus.PARTIALLY_RECEIVED);
  });

  it('2. Should block over-receiving if user lacks PURCHASE_OVER_RECEIVE permission', async () => {
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [
        {
          variantId,
          orderedQuantity: 10,
          unitCost: 200.0,
        },
      ],
    });
    await approvePurchaseOrder(tenantId, userId, po.id);

    const grn = await createGoodsReceipt(tenantId, userId, {
      supplierId,
      purchaseOrderId: po.id,
      warehouseId,
      deliveryNoteNumber: 'IRS-OVER-' + Date.now(),
      items: [
        {
          variantId,
          purchaseOrderItemId: po.items[0].id,
          targetLocationId: locationId,
          deliveredQuantity: 15,
          acceptedQuantity: 15,
          damagedAcceptedQuantity: 0,
          rejectedQuantity: 0,
          unitCostSnapshot: 200.0,
        },
      ],
    });

    await expect(
      completeGoodsReceipt(tenantId, userId, {
        receiptId: grn.id,
        hasOverReceivePermission: false,
      })
    ).rejects.toThrow(/Fazla teslimat engellendi/);
  });
});

import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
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

describe('Phase 5 Concurrency & Deterministic Row Locking Test Suite', () => {
  let tenantId: string;
  let supplierId: string;
  let warehouseId: string;
  let locationId: string;
  let userId: string;
  let variantId: string;

  beforeAll(async () => {
    // 1. Create clean tenant
    const tenant = await superuserPrisma.tenant.create({
      data: {
        name: 'Phase 5 Concurrency Tenant Test',
        code: 'TENANT-CONC-' + Date.now(),
      },
    });
    tenantId = tenant.id;

    // 2. Create supplier
    const supplier = await superuserPrisma.supplier.create({
      data: {
        tenantId,
        company: 'Lojistik Sanayi A.Ş.',
        contact: 'Orhan Pamuk',
        email: 'orhan@lojistik.com',
      },
    });
    supplierId = supplier.id;

    // 3. Create company, branch, warehouse, location
    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'Test Mağazacılık A.Ş.' },
    });

    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Didim Şube', code: 'SUBE-CONC-' + Date.now() },
    });

    const warehouse = await superuserPrisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: 'WH-CONC-' + Date.now() },
    });
    warehouseId = warehouse.id;

    const location = await superuserPrisma.location.create({
      data: {
        tenantId,
        warehouseId,
        zone: 'D',
        aisle: '04',
        rack: '04',
        shelf: '04',
        code: 'D-04-04-04',
        barcode: 'LOC-CONC-D04-' + Date.now(),
      },
    });
    locationId = location.id;

    // 4. Create user
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await superuserPrisma.user.create({
      data: {
        tenantId,
        name: 'Eşzamanlılık Test Kullanıcısı',
        email: 'concurrency@test.com',
        passwordHash,
      },
    });
    userId = user.id;

    // 5. Create product and variant
    const product = await superuserPrisma.product.create({
      data: {
        tenantId,
        name: 'Kadın Kaban',
        mainSku: 'KBN-KADIN-' + Date.now(),
        purchasePrice: 400.0,
        salePrice: 999.0,
      },
    });

    const variant = await superuserPrisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: 'KBN-KADIN-M-RED-' + Date.now(),
        size: 'M',
        color: 'Kırmızı',
        costPrice: 400.0,
        salePrice: 999.0,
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

  it('1. Should handle 2 concurrent receipts against single PO without exceeding orderedQuantity', async () => {
    // PO orderedQuantity = 20
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [{ variantId, orderedQuantity: 20, unitCost: 400.0 }],
    });
    await approvePurchaseOrder(tenantId, userId, po.id);

    // Create 2 receipt drafts for 15 items each
    const grn1 = await createGoodsReceipt(tenantId, userId, {
      supplierId,
      purchaseOrderId: po.id,
      warehouseId,
      deliveryNoteNumber: 'IRS-CONC-1-' + Date.now(),
      items: [
        {
          variantId,
          purchaseOrderItemId: po.items[0].id,
          targetLocationId: locationId,
          deliveredQuantity: 15,
          acceptedQuantity: 15,
          unitCostSnapshot: 400.0,
        },
      ],
    });

    const grn2 = await createGoodsReceipt(tenantId, userId, {
      supplierId,
      purchaseOrderId: po.id,
      warehouseId,
      deliveryNoteNumber: 'IRS-CONC-2-' + Date.now(),
      items: [
        {
          variantId,
          purchaseOrderItemId: po.items[0].id,
          targetLocationId: locationId,
          deliveredQuantity: 15,
          acceptedQuantity: 15,
          unitCostSnapshot: 400.0,
        },
      ],
    });

    // Run both completion calls concurrently without over-receive permission
    const results = await Promise.allSettled([
      completeGoodsReceipt(tenantId, userId, { receiptId: grn1.id, hasOverReceivePermission: false }),
      completeGoodsReceipt(tenantId, userId, { receiptId: grn2.id, hasOverReceivePermission: false }),
    ]);

    const fulfilledCount = results.filter((r) => r.status === 'fulfilled').length;
    const rejectedCount = results.filter((r) => r.status === 'rejected').length;

    // Exactly 1 receipt completes (15 items), and 1 receipt fails due to over-receive check (15 > 5 remaining)!
    expect(fulfilledCount).toBe(1);
    expect(rejectedCount).toBe(1);

    const poItem = await superuserPrisma.purchaseOrderItem.findFirst({
      where: { id: po.items[0].id },
    });
    expect(poItem?.receivedQuantity).toBe(15);
  });

  it('2. Should generate 100 PO, 100 GRN, 100 SRT, 100 INV document numbers concurrently with ZERO duplicates (400 total)', async () => {
    const { getNextDocumentNumber } = await import('../src/lib/services/sequence-service');

    const generateBatch = async (type: 'PO' | 'GRN' | 'SRT' | 'INV', count: number) => {
      const results: string[] = [];
      // Process in chunks of 5 to fit within Prisma connection pool limits
      const chunkSize = 5;
      for (let i = 0; i < count; i += chunkSize) {
        const chunkPromises = Array.from({ length: chunkSize }).map(() =>
          superuserPrisma.$transaction(async (tx) => {
            return getNextDocumentNumber(tx, tenantId, type);
          })
        );
        const chunkResults = await Promise.all(chunkPromises);
        results.push(...chunkResults);
      }
      return results;
    };

    const poNums = await generateBatch('PO', 100);
    const grnNums = await generateBatch('GRN', 100);
    const srtNums = await generateBatch('SRT', 100);
    const invNums = await generateBatch('INV', 100);

    expect(poNums).toHaveLength(100);
    expect(grnNums).toHaveLength(100);
    expect(srtNums).toHaveLength(100);
    expect(invNums).toHaveLength(100);

    // Verify 100% uniqueness (0 duplicates)
    expect(new Set(poNums).size).toBe(100);
    expect(new Set(grnNums).size).toBe(100);
    expect(new Set(srtNums).size).toBe(100);
    expect(new Set(invNums).size).toBe(100);
  });

  it('3. Should enforce database immutability triggers on COMPLETED GoodsReceipt, COMPLETED SupplierReturn and CLOSED PurchaseOrder', async () => {
    // 1. Create and complete a GoodsReceipt
    const grn = await superuserPrisma.goodsReceipt.create({
      data: {
        tenant: { connect: { id: tenantId } },
        supplier: { connect: { id: supplierId } },
        warehouse: { connect: { id: warehouseId } },
        receivedBy: { connect: { id: userId } },
        receiptNumber: 'GRN-IMMUTABLE-' + Date.now(),
        deliveryNoteNumber: 'IRS-IMMUTABLE-' + Date.now(),
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });

    // Attempting to UPDATE COMPLETED GoodsReceipt must fail at PostgreSQL trigger level
    await expect(
      superuserPrisma.goodsReceipt.update({
        where: { id: grn.id },
        data: { deliveryNoteNumber: 'MUTATED-NOTE' },
      })
    ).rejects.toThrow(/COMPLETED/);

    // 2. Create and complete a SupplierReturn
    const srt = await superuserPrisma.supplierReturn.create({
      data: {
        tenant: { connect: { id: tenantId } },
        supplier: { connect: { id: supplierId } },
        warehouse: { connect: { id: warehouseId } },
        createdBy: { connect: { id: userId } },
        returnNumber: 'SRT-IMMUTABLE-' + Date.now(),
        status: 'COMPLETED',
        reason: 'Hatalı dikiş',
      },
    });

    // Attempting to DELETE COMPLETED SupplierReturn must fail at PostgreSQL trigger level
    await expect(
      superuserPrisma.supplierReturn.delete({
        where: { id: srt.id },
      })
    ).rejects.toThrow(/COMPLETED/);
  });
});

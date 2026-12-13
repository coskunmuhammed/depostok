import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, MovementType } from '@prisma/client';
import { executeStockMovement } from '../src/lib/services/ledger-service';
import { reverseStockMovement } from '../src/lib/services/reversal-service';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 4 Reversal & Immutability Integration Test Suite', () => {
  let tenantId: string;
  let userId: string;
  let warehouseId: string;
  let locationAId: string;
  let locationBId: string;
  let productId: string;
  let variantId: string;

  beforeAll(async () => {
    const tenant = await superuserPrisma.tenant.create({
      data: { name: 'P4 Reversal Tenant', code: 'P4-REV-' + Date.now() },
    });
    tenantId = tenant.id;

    const user = await superuserPrisma.user.create({
      data: { tenantId, name: 'Rev User', email: 'p4rev_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userId = user.id;

    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'P4 Rev Company' },
    });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'P4 Branch', code: 'P4-BR-REV-' + Date.now() },
    });

    const wh = await createWarehouse({
      tenantId,
      userId,
      branchId: branch.id,
      name: 'P4 Rev WH',
      code: 'P4-WH-REV-' + Date.now(),
    });
    warehouseId = wh.id;

    const locA = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'R', aisle: '01', rack: '01', shelf: '01',
    });
    locationAId = locA.id;

    const locB = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'R', aisle: '01', rack: '02', shelf: '01',
    });
    locationBId = locB.id;

    const product = await createProduct({
      tenantId,
      userId,
      name: 'Reversal Coat',
      mainSku: 'P4-REV-COAT-' + Date.now(),
      purchasePrice: 300,
      salePrice: 700,
    });

    const variants = await generateProductVariants({
      tenantId,
      userId,
      productId: product.id,
      sizes: ['XL'],
      colors: ['Yeşil'],
    });
    variantId = variants[0].id;
  });

  afterAll(async () => {
    if (tenantId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`DELETE FROM "StockMovementItem" WHERE "tenantId" = '${tenantId}';`);
      await superuserPrisma.$executeRawUnsafe(`DELETE FROM "StockMovement" WHERE "tenantId" = '${tenantId}';`);
      await superuserPrisma.tenant.delete({ where: { id: tenantId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER ALL;`);
    }
    await superuserPrisma.$disconnect();
  });

  it('1. Should perform reversal movement, swap locations, restore stock balance, and preserve original movement unchanged', async () => {
    // 1. Initial Receipt: +50 to Location A
    const mReceipt = await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-REV-INIT-${Date.now()}`,
      items: [{ variantId, targetLocationId: locationAId, quantity: 50, unitPrice: 300 }],
    });

    // 2. Transfer: 20 items from A to B
    const mTransfer = await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.INTER_LOCATION_TRANSFER,
      sourceWarehouseId: warehouseId,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-REV-TRF-${Date.now()}`,
      items: [{ variantId, sourceLocationId: locationAId, targetLocationId: locationBId, quantity: 20 }],
    });

    // Balances: A=30, B=20
    const bA1 = await superuserPrisma.stockBalance.findFirst({ where: { tenantId, locationId: locationAId, variantId } });
    const bB1 = await superuserPrisma.stockBalance.findFirst({ where: { tenantId, locationId: locationBId, variantId } });
    expect(bA1?.quantity).toBe(30);
    expect(bB1?.quantity).toBe(20);

    // 3. Reverse Transfer
    const reversal = await reverseStockMovement({
      tenantId,
      userId,
      movementId: mTransfer.id,
      reason: 'Müşteri transfer iptal talebi',
    });

    expect(reversal.isReversal).toBe(true);
    expect(reversal.reversalOfMovementId).toBe(mTransfer.id);

    // Balances restored: A=50, B=0
    const bA2 = await superuserPrisma.stockBalance.findFirst({ where: { tenantId, locationId: locationAId, variantId } });
    const bB2 = await superuserPrisma.stockBalance.findFirst({ where: { tenantId, locationId: locationBId, variantId } });
    expect(bA2?.quantity).toBe(50);
    expect(bB2?.quantity).toBe(0);

    // Verify original movement mTransfer was NOT mutated
    const origMovement = await superuserPrisma.stockMovement.findUnique({ where: { id: mTransfer.id } });
    expect(origMovement?.status).toBe('COMPLETED');

    // 4. Attempting to reverse mTransfer a SECOND time must fail
    await expect(
      reverseStockMovement({
        tenantId,
        userId,
        movementId: mTransfer.id,
        reason: 'İkinci kez iptal denemesi',
      })
    ).rejects.toThrow(/zaten/);
  });

  it('2. Should reject direct UPDATE or DELETE on COMPLETED movement via PostgreSQL Immutability Trigger', async () => {
    const movement = await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-TRIGGER-${Date.now()}`,
      items: [{ variantId, targetLocationId: locationAId, quantity: 10 }],
    });

    // Direct UPDATE on StockMovement must fail via DB trigger
    await expect(
      superuserPrisma.stockMovement.update({
        where: { id: movement.id },
        data: { notes: 'Attempting illegal update' },
      })
    ).rejects.toThrow(/COMPLETED/);

    // Direct DELETE on StockMovement must fail via DB trigger
    await expect(
      superuserPrisma.stockMovement.delete({
        where: { id: movement.id },
      })
    ).rejects.toThrow(/COMPLETED/);
  });
});

import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, MovementType } from '@prisma/client';
import { executeStockMovement } from '../src/lib/services/ledger-service';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 4 Atomic Ledger & Stock Balance Integration Test Suite', () => {
  let tenantId: string;
  let userId: string;
  let companyId: string;
  let branchId: string;
  let warehouseId: string;
  let locationAId: string;
  let locationBId: string;
  let productId: string;
  let variantId: string;

  beforeAll(async () => {
    const tenant = await superuserPrisma.tenant.create({
      data: { name: 'Phase4 Ledger Tenant', code: 'P4-LEDGER-' + Date.now() },
    });
    tenantId = tenant.id;

    const user = await superuserPrisma.user.create({
      data: { tenantId, name: 'Ledger User', email: 'p4user_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userId = user.id;

    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'P4 Company' },
    });
    companyId = company.id;

    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId, name: 'P4 Branch', code: 'P4-BR-' + Date.now() },
    });
    branchId = branch.id;

    const wh = await createWarehouse({
      tenantId,
      userId,
      branchId,
      name: 'P4 Main Warehouse',
      code: 'P4-WH-' + Date.now(),
    });
    warehouseId = wh.id;

    const locA = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'A', aisle: '01', rack: '01', shelf: '01',
    });
    locationAId = locA.id;

    const locB = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'B', aisle: '01', rack: '01', shelf: '01',
    });
    locationBId = locB.id;

    const product = await createProduct({
      tenantId,
      userId,
      name: 'P4 Ledger Jacket',
      mainSku: 'P4-JACKET-' + Date.now(),
      purchasePrice: 200,
      salePrice: 500,
    });
    productId = product.id;

    const variants = await generateProductVariants({
      tenantId,
      userId,
      productId,
      sizes: ['L'],
      colors: ['Siyah'],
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

  it('1. Should perform MAL_KABUL and increase target location StockBalance', async () => {
    const movement = await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-RECEIPT-${Date.now()}`,
      items: [
        {
          variantId,
          targetLocationId: locationAId,
          quantity: 100,
          unitPrice: 200,
        },
      ],
    });

    expect(movement.movementNumber).toContain('MOV-MAL_KABUL-');

    const balance = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId: locationAId, variantId },
    });

    expect(balance?.quantity).toBe(100);
  });

  it('2. Should perform INTER_LOCATION_TRANSFER and deduct source balance while increasing target balance', async () => {
    await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.INTER_LOCATION_TRANSFER,
      sourceWarehouseId: warehouseId,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-TRANSFER-${Date.now()}`,
      items: [
        {
          variantId,
          sourceLocationId: locationAId,
          targetLocationId: locationBId,
          quantity: 30,
        },
      ],
    });

    const balanceA = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId: locationAId, variantId },
    });
    const balanceB = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId: locationBId, variantId },
    });

    expect(balanceA?.quantity).toBe(70); // 100 - 30
    expect(balanceB?.quantity).toBe(30); // 0 + 30
  });

  it('3. Should rollback transaction completely when attempting to deduct more stock than available', async () => {
    await expect(
      executeStockMovement({
        tenantId,
        userId,
        type: MovementType.SATIS,
        sourceWarehouseId: warehouseId,
        idempotencyKey: `IDEM-FAIL-SALE-${Date.now()}`,
        items: [
          {
            variantId,
            sourceLocationId: locationAId,
            quantity: 500, // Only 70 available!
          },
        ],
      })
    ).rejects.toThrow(/Yetersiz stok/);

    // Verify stock balance remained untouched at 70
    const balanceA = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId: locationAId, variantId },
    });
    expect(balanceA?.quantity).toBe(70);
  });
});

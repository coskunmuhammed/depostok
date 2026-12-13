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

describe('Phase 4 Idempotency Integration Test Suite', () => {
  let tenantId: string;
  let userId: string;
  let warehouseId: string;
  let locationId: string;
  let variantId: string;

  beforeAll(async () => {
    const tenant = await superuserPrisma.tenant.create({
      data: { name: 'P4 Idem Tenant', code: 'P4-IDEM-' + Date.now() },
    });
    tenantId = tenant.id;

    const user = await superuserPrisma.user.create({
      data: { tenantId, name: 'Idem User', email: 'p4idem_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userId = user.id;

    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'P4 Idem Company' },
    });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'P4 Branch', code: 'P4-BR-IDEM-' + Date.now() },
    });

    const wh = await createWarehouse({
      tenantId,
      userId,
      branchId: branch.id,
      name: 'P4 Idem WH',
      code: 'P4-WH-IDEM-' + Date.now(),
    });
    warehouseId = wh.id;

    const loc = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'I', aisle: '01', rack: '01', shelf: '01',
    });
    locationId = loc.id;

    const product = await createProduct({
      tenantId,
      userId,
      name: 'Idempotency Product',
      mainSku: 'P4-IDEM-PROD-' + Date.now(),
      purchasePrice: 50,
      salePrice: 100,
    });

    const variants = await generateProductVariants({
      tenantId,
      userId,
      productId: product.id,
      sizes: ['S'],
      colors: ['Mavi'],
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

  it('1. Should return existing movement without duplicate balance mutation when replaying identical idempotencyKey', async () => {
    const key = `KEY-REPLAY-${Date.now()}`;

    // First request: MAL_KABUL +20
    const m1 = await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: key,
      items: [{ variantId, targetLocationId: locationId, quantity: 20 }],
    });

    // Replay identical request
    const m2 = await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: key,
      items: [{ variantId, targetLocationId: locationId, quantity: 20 }],
    });

    expect(m1.id).toBe(m2.id);
    expect(m1.movementNumber).toBe(m2.movementNumber);

    // Verify balance is 20 (not 40!)
    const balance = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId, variantId },
    });
    expect(balance?.quantity).toBe(20);
  });

  it('2. Should reject request with IDEMPOTENCY_PAYLOAD_MISMATCH when same key is sent with different payload', async () => {
    const key = `KEY-MISMATCH-${Date.now()}`;

    await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: key,
      items: [{ variantId, targetLocationId: locationId, quantity: 10 }],
    });

    // Send same key with DIFFERENT payload (quantity 50 instead of 10)
    await expect(
      executeStockMovement({
        tenantId,
        userId,
        type: MovementType.MAL_KABUL,
        targetWarehouseId: warehouseId,
        idempotencyKey: key,
        items: [{ variantId, targetLocationId: locationId, quantity: 50 }],
      })
    ).rejects.toThrow(/Aynı Idempotency Key farklı istek içeriği ile gönderilemez/);
  });
});

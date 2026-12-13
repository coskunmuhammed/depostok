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

describe('Phase 4 Concurrency & Deterministic Row Locking Integration Test Suite', () => {
  let tenantId: string;
  let userId: string;
  let warehouseId: string;
  let locationId: string;
  let variantId: string;

  beforeAll(async () => {
    const tenant = await superuserPrisma.tenant.create({
      data: { name: 'P4 Concurrency Tenant', code: 'P4-CONCUR-' + Date.now() },
    });
    tenantId = tenant.id;

    const user = await superuserPrisma.user.create({
      data: { tenantId, name: 'Concur User', email: 'p4con_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userId = user.id;

    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'P4 Concur Company' },
    });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'P4 Branch', code: 'P4-BR-CON-' + Date.now() },
    });

    const wh = await createWarehouse({
      tenantId,
      userId,
      branchId: branch.id,
      name: 'P4 Concur WH',
      code: 'P4-WH-CON-' + Date.now(),
    });
    warehouseId = wh.id;

    const loc = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'C', aisle: '01', rack: '01', shelf: '01',
    });
    locationId = loc.id;

    const product = await createProduct({
      tenantId,
      userId,
      name: 'Concurrent Item',
      mainSku: 'P4-CON-ITEM-' + Date.now(),
      purchasePrice: 10,
      salePrice: 20,
    });

    const variants = await generateProductVariants({
      tenantId,
      userId,
      productId: product.id,
      sizes: ['M'],
      colors: ['Kırmızı'],
    });
    variantId = variants[0].id;

    // Initialize initial stock balance to exactly 50 items
    await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-INIT-${Date.now()}`,
      items: [
        {
          variantId,
          targetLocationId: locationId,
          quantity: 50,
        },
      ],
    });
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

  it('1. Should handle 20 concurrent stock deductions without dropping stock below 0', async () => {
    // 20 concurrent deduction requests asking for 5 items each (total 100 items requested from 50 inventory)
    const promises = [];
    for (let i = 0; i < 20; i++) {
      promises.push(
        executeStockMovement({
          tenantId,
          userId,
          type: MovementType.SATIS,
          sourceWarehouseId: warehouseId,
          idempotencyKey: `IDEM-SALE-CONCUR-${i}-${Date.now()}`,
          items: [
            {
              variantId,
              sourceLocationId: locationId,
              quantity: 5,
            },
          ],
        }).then(
          (res) => ({ status: 'fulfilled', value: res }),
          (err) => ({ status: 'rejected', reason: err })
        )
      );
    }

    const results = await Promise.all(promises);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    // Exactly 10 requests must succeed (10 x 5 = 50)
    expect(fulfilled.length).toBe(10);
    // Exactly 10 requests must fail with insufficient stock
    expect(rejected.length).toBe(10);

    // Verify stock balance is exactly 0 and NEVER negative
    const finalBalance = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId, variantId },
    });
    expect(finalBalance?.quantity).toBe(0);
  }, 20000);
});

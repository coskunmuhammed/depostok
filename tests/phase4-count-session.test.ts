import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, MovementType, CountStatus } from '@prisma/client';
import { executeStockMovement } from '../src/lib/services/ledger-service';
import {
  startCountSession,
  completeCountSession,
  approveCountSession,
} from '../src/lib/services/count-session-service';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 4 Count Session & Approval Integration Test Suite', () => {
  let tenantId: string;
  let userId: string;
  let warehouseId: string;
  let locationId: string;
  let variantId: string;

  beforeAll(async () => {
    const tenant = await superuserPrisma.tenant.create({
      data: { name: 'P4 Count Tenant', code: 'P4-CNT-' + Date.now() },
    });
    tenantId = tenant.id;

    const user = await superuserPrisma.user.create({
      data: { tenantId, name: 'Count User', email: 'p4cnt_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userId = user.id;

    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'P4 Count Company' },
    });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'P4 Branch', code: 'P4-BR-CNT-' + Date.now() },
    });

    const wh = await createWarehouse({
      tenantId,
      userId,
      branchId: branch.id,
      name: 'P4 Count WH',
      code: 'P4-WH-CNT-' + Date.now(),
    });
    warehouseId = wh.id;

    const loc = await createShelfLocation({
      tenantId,
      userId,
      warehouseId,
      zone: 'S', aisle: '01', rack: '01', shelf: '01',
    });
    locationId = loc.id;

    const product = await createProduct({
      tenantId,
      userId,
      name: 'Count Socks',
      mainSku: 'P4-SOCKS-' + Date.now(),
      purchasePrice: 15,
      salePrice: 40,
    });

    const variants = await generateProductVariants({
      tenantId,
      userId,
      productId: product.id,
      sizes: ['STD'],
      colors: ['Beyaz'],
    });
    variantId = variants[0].id;

    // Initial Receipt: 100 items in stock
    await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      targetWarehouseId: warehouseId,
      idempotencyKey: `IDEM-CNT-INIT-${Date.now()}`,
      items: [{ variantId, targetLocationId: locationId, quantity: 100 }],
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

  it('1. Should freeze expectedQuantity snapshot, complete count, and apply SAYIM_DUZELTME movement on approval', async () => {
    // 1. Start Count Session (freezes expectedQuantity snapshot = 100)
    const session = await startCountSession({
      tenantId,
      userId,
      warehouseId,
      notes: 'Haftalık Genel Stok Sayımı',
    });

    expect(session.sessionNumber).toContain('CNT-');
    expect(session.status).toBe(CountStatus.IN_PROGRESS);

    // 2. Count Items: Scanned 105 items (+5 surplus found in warehouse)
    await superuserPrisma.countItem.updateMany({
      where: { sessionId: session.id, variantId },
      data: { countedQuantity: 105, difference: 5, scannedByUserId: userId },
    });

    // 3. Complete Count Session
    const completedSession = await completeCountSession({
      tenantId,
      userId,
      sessionId: session.id,
    });
    expect(completedSession.status).toBe(CountStatus.WAITING_APPROVAL);

    // 4. Approve Count Session
    const adjustmentMovement = await approveCountSession({
      tenantId,
      userId,
      sessionId: session.id,
    });

    expect(adjustmentMovement).not.toBeNull();
    expect(adjustmentMovement?.type).toBe(MovementType.SAYIM_DUZELTME);

    // 5. Verify updated stock balance is 105
    const updatedBalance = await superuserPrisma.stockBalance.findFirst({
      where: { tenantId, locationId, variantId },
    });
    expect(updatedBalance?.quantity).toBe(105);

    // 6. Attempting to approve a second time must fail
    await expect(
      approveCountSession({
        tenantId,
        userId,
        sessionId: session.id,
      })
    ).rejects.toThrow(/zaten/);
  });

  // Intent: a line nobody counted still holds 0, so neither completing nor approving may write it to stock.
  it('2. Should refuse to complete with an uncounted line, or to approve a count still in progress', async () => {
    const stock = async () =>
      (await superuserPrisma.stockBalance.findFirstOrThrow({ where: { tenantId, locationId, variantId } })).quantity;
    const before = await stock();
    const session = await startCountSession({ tenantId, userId, warehouseId, notes: 'Raf kontrolü' });

    await expect(completeCountSession({ tenantId, userId, sessionId: session.id })).rejects.toThrow(
      /1 satır henüz sayılmadı/
    );
    await expect(approveCountSession({ tenantId, userId, sessionId: session.id })).rejects.toThrow(
      /tamamlanmadan onaylanamaz/
    );
    expect(await stock()).toBe(before);
  });
});

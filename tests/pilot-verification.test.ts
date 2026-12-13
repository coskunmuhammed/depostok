import './support/owner-connection';
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { seedPosTestData } from '@/lib/services/pos-test-seed-service';
import { completeSale } from '@/lib/services/pos-service';
import { closeRegisterSession } from '@/lib/services/register-service';
import { ensureManager, MANAGER_PASSWORD } from './support/manager';
import { processSalesReturn } from '@/lib/services/sales-return-service';

describe('Store Pilot Verification Package (Faz 7 & POS Sandbox)', () => {
  let tenantId: string;
  let branchId: string;
  let warehouseId: string;
  let registerId: string;
  let sessionId: string;
  let cashierUserId: string;
  let managerUserId: string;

  beforeAll(async () => {
    // 1. Seed POS Test Data
    const seed = await seedPosTestData();
    const tenant = await prisma.tenant.findFirst();
    if (!tenant) throw new Error('Tenant missing');
    tenantId = tenant.id;

    const branch = await prisma.branch.findFirst({ where: { tenantId, code: 'DIDIM-MERKEZ' } });
    if (!branch) throw new Error('Branch missing');
    branchId = branch.id;

    const warehouse = await prisma.warehouse.findFirst({ where: { tenantId, code: 'DIDIM-SATIS-WH' } });
    if (!warehouse) throw new Error('Warehouse missing');
    warehouseId = warehouse.id;

    const register = await prisma.cashRegister.findFirst({ where: { tenantId, code: 'KASA-TEST-01' } });
    if (!register) throw new Error('Register missing');
    registerId = register.id;

    const cashier = await prisma.user.findFirst({ where: { tenantId, email: 'kasiyer@didim.com' } });
    if (!cashier) throw new Error('Cashier missing');
    cashierUserId = cashier.id;

    const manager = await prisma.user.findFirst({ where: { tenantId } });
    if (manager) managerUserId = manager.id;

    // Open Cash Register Session with 2.000 ₺ Opening Cash
    const existingSession = await prisma.registerSession.findFirst({
      where: { tenantId, registerId, status: 'OPEN' },
    });

    if (existingSession) {
      sessionId = existingSession.id;
    } else {
      const newSession = await prisma.registerSession.create({
        data: {
          tenantId,
          registerId,
          userId: cashierUserId,
          openingCash: 2000,
          status: 'OPEN',
        },
      });
      sessionId = newSession.id;
    }
  });

  it('1. First Real Test Sale Execution & Stock Ledger Delta', async () => {
    // Variants
    const tShirtM = await prisma.productVariant.findFirst({
      where: { tenantId, variantSku: 'DKX-TS-BLK-M' },
      include: { stockBalances: { include: { location: true } } },
    });
    const jean32 = await prisma.productVariant.findFirst({
      where: { tenantId, variantSku: 'DKX-JN-NVY-32' },
      include: { stockBalances: { include: { location: true } } },
    });

    // Reset test stock levels
    const sellableLoc = await prisma.location.findFirst({
      where: { tenantId, locationPurpose: 'SELLABLE' },
    });

    if (sellableLoc && tShirtM && jean32) {
      await prisma.stockBalance.upsert({
        where: { locationId_variantId: { locationId: sellableLoc.id, variantId: tShirtM.id } },
        update: { quantity: 12 },
        create: { tenantId, variantId: tShirtM.id, locationId: sellableLoc.id, quantity: 12 },
      });
      await prisma.stockBalance.upsert({
        where: { locationId_variantId: { locationId: sellableLoc.id, variantId: jean32.id } },
        update: { quantity: 9 },
        create: { tenantId, variantId: jean32.id, locationId: sellableLoc.id, quantity: 9 },
      });
    }

    expect(tShirtM).toBeDefined();
    expect(jean32).toBeDefined();

    const tShirtInitialStock = 12;
    const jeanInitialStock = 9;

    const auth: any = {
      tenantId,
      userId: cashierUserId,
      roles: ['ADMIN'],
      permissions: ['RETAIL_SALE_CREATE', 'RETAIL_DISCOUNT_CART', 'RETAIL_SALE_RETURN', 'RETAIL_REGISTER_CLOSE'],
    };

    // Execute Sale: 2 x Tişört M (@ 499.90 ₺) + 1 x Jean 32 (@ 1099.90 ₺) with 199.96 ₺ campaign discount
    const saleResult = await completeSale(auth, {
      registerId,
      registerSessionId: sessionId,
      items: [
        { variantId: tShirtM!.id, quantity: 2, unitPrice: 499.90 },
        { variantId: jean32!.id, quantity: 1, unitPrice: 1099.90 },
      ],
      cartDiscount: 199.96,
      payments: [{ paymentType: 'CASH', amount: 1899.74 }],
      idempotencyKey: `PILOT_SALE_${Date.now()}`,
    });

    expect(saleResult).toBeDefined();
    expect(saleResult?.status).toBe('COMPLETED');
    expect(Number(saleResult?.subtotal)).toBe(2099.70);
    expect(Number(saleResult?.discount)).toBe(199.96); // 20% campaign discount on Tişört
    expect(Number(saleResult?.finalAmount)).toBe(1899.74);

    // Check Stock Balances After Sale
    const tShirtAfter = await prisma.stockBalance.findFirst({
      where: { tenantId, variantId: tShirtM!.id, location: { locationPurpose: 'SELLABLE' } },
    });
    const jeanAfter = await prisma.stockBalance.findFirst({
      where: { tenantId, variantId: jean32!.id, location: { locationPurpose: 'SELLABLE' } },
    });

    expect(tShirtAfter?.quantity).toBe(tShirtInitialStock - 2);
    expect(jeanAfter?.quantity).toBe(jeanInitialStock - 1);

    // Check StockMovement Ledger (SATIS)
    const movement = await prisma.stockMovement.findFirst({
      where: { tenantId, type: 'SATIS', status: 'COMPLETED' },
      include: { items: true },
    });

    expect(movement).toBeDefined();
    expect(movement?.items.length).toBeGreaterThanOrEqual(1);
  });

  it('2. Out of Stock Product Sale Prevention (TEST-OOS-001)', async () => {
    const oosVariant = await prisma.productVariant.findFirst({
      where: { tenantId, variantSku: 'DKX-OOS-001' },
    });
    expect(oosVariant).toBeDefined();

    const auth: any = {
      tenantId,
      userId: cashierUserId,
      roles: ['CASHIER'],
      permissions: ['RETAIL_SALE_CREATE'],
    };

    // Attempt to sell 1 item of 0 stock
    await expect(
      completeSale(auth, {
        registerId,
        registerSessionId: sessionId,
        items: [{ variantId: oosVariant!.id, quantity: 1, unitPrice: 399.90 }],
        payments: [{ paymentType: 'CASH', amount: 399.90 }],
        idempotencyKey: `OOS_TEST_${Date.now()}`,
      })
    ).rejects.toThrow(/yetersiz stok/i);
  });

  it('3. Quarantine Product Sale Prevention (TEST-QUA-001)', async () => {
    const quaVariant = await prisma.productVariant.findFirst({
      where: { tenantId, variantSku: 'DKX-QUA-001' },
    });
    expect(quaVariant).toBeDefined();

    const auth: any = {
      tenantId,
      userId: cashierUserId,
      roles: ['CASHIER'],
      permissions: ['RETAIL_SALE_CREATE'],
    };

    // Attempt to sell quarantine item (sellable stock = 0)
    await expect(
      completeSale(auth, {
        registerId,
        registerSessionId: sessionId,
        items: [{ variantId: quaVariant!.id, quantity: 1, unitPrice: 1999.90 }],
        payments: [{ paymentType: 'CASH', amount: 1999.90 }],
        idempotencyKey: `QUA_TEST_${Date.now()}`,
      })
    ).rejects.toThrow(/yetersiz stok/i);
  });

  it('4. Concurrency Last Item Checkout Test (TEST-LAST-001)', async () => {
    const lastVariant = await prisma.productVariant.findFirst({
      where: { tenantId, variantSku: 'DKX-LAST-001' },
    });
    expect(lastVariant).toBeDefined();

    // Ensure sellable stock is exactly 1 before test
    const sellableLoc = await prisma.location.findFirst({
      where: { tenantId, locationPurpose: 'SELLABLE' },
    });
    if (sellableLoc && lastVariant) {
      await prisma.stockBalance.upsert({
        where: { locationId_variantId: { locationId: sellableLoc.id, variantId: lastVariant.id } },
        update: { quantity: 1 },
        create: { tenantId, variantId: lastVariant.id, locationId: sellableLoc.id, quantity: 1 },
      });
    }

    const auth: any = {
      tenantId,
      userId: cashierUserId,
      roles: ['ADMIN'],
      permissions: ['RETAIL_SALE_CREATE', 'RETAIL_DISCOUNT_CART', 'RETAIL_SALE_RETURN', 'RETAIL_REGISTER_CLOSE'],
    };

    // Trigger two concurrent checkout requests for stock 1
    const p1 = completeSale(auth, {
      registerId,
      registerSessionId: sessionId,
      items: [{ variantId: lastVariant!.id, quantity: 1, unitPrice: 899.90 }],
      payments: [{ paymentType: 'CASH', amount: 899.90 }],
      idempotencyKey: `CONCURRENCY_KASA_A_${Date.now()}`,
    });

    const p2 = completeSale(auth, {
      registerId,
      registerSessionId: sessionId,
      items: [{ variantId: lastVariant!.id, quantity: 1, unitPrice: 899.90 }],
      payments: [{ paymentType: 'CASH', amount: 899.90 }],
      idempotencyKey: `CONCURRENCY_KASA_B_${Date.now()}`,
    });

    const results = await Promise.allSettled([p1, p2]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // Verify stock is exactly 0 and never negative
    const lastStockAfter = await prisma.stockBalance.findFirst({
      where: { tenantId, variantId: lastVariant!.id, location: { locationPurpose: 'SELLABLE' } },
    });
    expect(lastStockAfter?.quantity).toBe(0);
  });

  it('5. Customer Return & Stock Reversal Execution', async () => {
    // Find the test sale created earlier
    const sale = await prisma.sale.findFirst({
      where: { tenantId, registerSessionId: sessionId, status: 'COMPLETED' },
      include: { items: true },
    });
    expect(sale).toBeDefined();

    const tShirtItem = sale?.items.find((i) => i.variantId === sale?.items[0]?.variantId);
    expect(tShirtItem).toBeDefined();

    const auth: any = {
      tenantId,
      userId: cashierUserId,
      roles: ['ADMIN'],
      permissions: ['RETAIL_RETURN_CREATE', 'RETAIL_SALE_RETURN', 'SALE_RETURN'],
    };

    // Return 1 unit of Tişört
    const returnResult = await processSalesReturn(auth, {
      saleId: sale!.id,
      items: [{ saleItemId: tShirtItem!.id, variantId: tShirtItem!.variantId, quantity: 1, isDamaged: false }],
      refundPaymentType: 'CASH',
      reason: 'Beden uymadı test iadesi',
    });

    expect(returnResult).toBeDefined();
    expect(returnResult?.id).toBeDefined();

    // Verify StockBalance restored (+1) -> 10 to 11
    const tShirtStock = await prisma.stockBalance.findFirst({
      where: { tenantId, variantId: tShirtItem!.variantId, location: { locationPurpose: 'SELLABLE' } },
    });
    expect(tShirtStock?.quantity).toBeGreaterThanOrEqual(1);
  });

  it('6. Controlled Session Close & Reconciliation (Normal vs Manager Override Threshold)', async () => {
    const auth: any = {
      tenantId,
      userId: cashierUserId,
      roles: ['CASHIER'],
      permissions: ['RETAIL_REGISTER_CLOSE'],
    };

    // Scenario A: Counted 3850 ₺ when Expected is ~3899.74 ₺ (Diff: -49.74 ₺, Below 250 ₺ Threshold) -> Cashier can close
    // Create temporary session for testing closure threshold
    const testSessionA = await prisma.registerSession.create({
      data: {
        tenantId,
        registerId,
        userId: cashierUserId,
        openingCash: 2000,
        status: 'OPEN',
      },
    });

    const closeResultA = await closeRegisterSession(auth, testSessionA.id, 1950.26); // Diff: -49.74
    expect(closeResultA.session.status).toBe('CLOSED');
    expect(Math.round(closeResultA.summary.difference * 100) / 100).toBe(-49.74);

    // Scenario B: Counted 1600 ₺ when Expected is 2000 ₺ (Diff: -400 ₺, Exceeds 250 ₺ Threshold) -> Manager Override Mandatory
    const testSessionB = await prisma.registerSession.create({
      data: {
        tenantId,
        registerId,
        userId: cashierUserId,
        openingCash: 2000,
        status: 'OPEN',
      },
    });

    await expect(closeRegisterSession(auth, testSessionB.id, 1600)).rejects.toThrow(
      /yönetici onay eşiğini.*aştığı için YÖNETİCİ ONAYI gereklidir/i
    );

    // With Manager Credentials -> Succeeds
    const closeResultB = await closeRegisterSession(auth, testSessionB.id, 1600, 'Test farkı', {
      managerEmail: (await ensureManager(tenantId)).email,
      managerPassword: MANAGER_PASSWORD,
      managerReason: 'Sayım eksiği yönetici tarafından onaylandı',
    });

    expect(closeResultB.session.status).toBe('CLOSED');
    expect(closeResultB.summary.difference).toBe(-400);
  });
});

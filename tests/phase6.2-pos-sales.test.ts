import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, withTenantTransaction } from '../src/lib/prisma';
import { AuthContext } from '../src/lib/auth-context';
import {
  createRegister,
  openRegisterSession,
  closeRegisterSession,
  getRegisters,
  getActiveRegisterSession,
} from '../src/lib/services/register-service';
import {
  lookupPosProduct,
  completeSale,
  holdSale,
  cancelSale,
  getSalesHistory,
  getSaleDetail,
  getPosDashboardStats,
} from '../src/lib/services/pos-service';
import { processSalesReturn } from '../src/lib/services/sales-return-service';
import { ReceiptPrintEngine, BrowserPrintProvider } from '../src/lib/receipt/receipt-engine';
import { MovementType, SaleStatus, RegisterSessionStatus, BarcodeType } from '@prisma/client';

describe('Phase 6.2 Retail Sales / POS Terminal & Stock Deduction Integration Test Suite', () => {
  let tenantId: string;
  let adminUserId: string;
  let cashierUserId: string;
  let branchId: string;
  let warehouseId: string;
  let sellableLocationId: string;
  let quarantineLocationId: string;
  let registerId: string;
  let variantId1: string;
  let variantId2: string;
  let barcode1: string;
  let barcode2: string;

  let adminAuth: AuthContext;
  let cashierAuth: AuthContext;

  beforeAll(async () => {
    // 1. Create Test Tenant
    const tenant = await prisma.tenant.create({
      data: {
        name: 'POS Test Tenant',
        code: `POS-TENANT-${Date.now()}`,
      },
    });
    tenantId = tenant.id;

    // 2. Create Admin & Cashier Users
    const adminUser = await prisma.user.create({
      data: {
        tenantId,
        name: 'POS Admin User',
        email: `pos-admin-${Date.now()}@test.com`,
        passwordHash: 'hashed',
      },
    });
    adminUserId = adminUser.id;

    const cashierUser = await prisma.user.create({
      data: {
        tenantId,
        name: 'POS Cashier Staff',
        email: `pos-cashier-${Date.now()}@test.com`,
        passwordHash: 'hashed',
      },
    });
    cashierUserId = cashierUser.id;

    // Set up AuthContexts
    adminAuth = {
      userId: adminUserId,
      tenantId,
      name: 'POS Admin',
      email: 'pos-admin@test.com',
      roles: ['ADMIN'],
      permissions: ['RETAIL_POS_ACCESS', 'RETAIL_SALE_CREATE', 'RETAIL_SALE_VIEW', 'RETAIL_PRICE_OVERRIDE'],
    };

    cashierAuth = {
      userId: cashierUserId,
      tenantId,
      name: 'POS Cashier',
      email: 'pos-cashier@test.com',
      roles: ['CASHIER'],
      permissions: [
        'RETAIL_POS_ACCESS',
        'RETAIL_SALE_CREATE',
        'RETAIL_SALE_VIEW',
        'RETAIL_REGISTER_OPEN',
        'RETAIL_REGISTER_CLOSE',
        'RETAIL_RECEIPT_PRINT',
        'RETAIL_RECEIPT_REPRINT',
        'RETAIL_SALE_RETURN',
      ],
    };

    // 3. Create Company, Branch, Warehouse & Locations
    const company = await prisma.company.create({
      data: { tenantId, name: 'Didim POS Company' },
    });

    const branch = await prisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Didim Mağaza Branch', code: `BR-${Date.now()}` },
    });
    branchId = branch.id;

    const warehouse = await prisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Didim Mağaza Warehouse', code: `WH-${Date.now()}`, type: 'STORE' },
    });
    warehouseId = warehouse.id;

    const sellableLocation = await prisma.location.create({
      data: {
        tenantId,
        warehouseId: warehouse.id,
        zone: 'M',
        aisle: '01',
        rack: 'A',
        shelf: '01',
        code: `M-01-A-01-${Date.now()}`,
        barcode: `LOC-POS-${Date.now()}`,
        isSellable: true,
        isQuarantine: false,
      },
    });
    sellableLocationId = sellableLocation.id;

    const quarantineLocation = await prisma.location.create({
      data: {
        tenantId,
        warehouseId: warehouse.id,
        zone: 'Q',
        aisle: '01',
        rack: 'Q',
        shelf: '01',
        code: `Q-01-Q-01-${Date.now()}`,
        barcode: `LOC-QUAR-${Date.now()}`,
        isSellable: false,
        isQuarantine: true,
        locationPurpose: 'QUARANTINE',
      },
    });
    quarantineLocationId = quarantineLocation.id;

    // 4. Create CashRegister
    const reg = await createRegister(adminAuth, {
      branchId: branch.id,
      warehouseId: warehouse.id,
      defaultLocationId: sellableLocation.id,
      code: `KASA-01-${Date.now()}`,
      name: 'Didim Mağaza Kasa 1',
    });
    registerId = reg.id;

    // 5. Create Products & ProductVariants with Stock
    barcode1 = `8691000${Math.floor(100000 + Math.random() * 900000)}`;
    barcode2 = `8692000${Math.floor(100000 + Math.random() * 900000)}`;

    const product1 = await prisma.product.create({
      data: {
        tenantId,
        name: 'Siyah Oversize Tişört',
        mainSku: `SKU-TSHIRT-${Date.now()}`,
        purchasePrice: 150.0,
        salePrice: 499.9,
        vatRate: 20.0,
        criticalStockLevel: 3,
      },
    });

    const variant1 = await prisma.productVariant.create({
      data: {
        tenantId,
        productId: product1.id,
        variantSku: `VAR-TSHIRT-M-${Date.now()}`,
        size: 'M',
        color: 'Siyah',
        salePrice: 499.9,
        costPrice: 150.0,
      },
    });
    variantId1 = variant1.id;

    await prisma.barcode.create({
      data: { tenantId, variantId: variant1.id, code: barcode1, type: BarcodeType.EAN13, isPrimary: true },
    });

    // Add initial stock balance of 10 units for Variant 1 at sellableLocation
    await prisma.stockBalance.create({
      data: { tenantId, locationId: sellableLocation.id, variantId: variant1.id, quantity: 10, reservedQty: 0 },
    });

    const product2 = await prisma.product.create({
      data: {
        tenantId,
        name: 'Jean Pantolon 32',
        mainSku: `SKU-JEAN-${Date.now()}`,
        purchasePrice: 300.0,
        salePrice: 899.9,
        vatRate: 20.0,
      },
    });

    const variant2 = await prisma.productVariant.create({
      data: {
        tenantId,
        productId: product2.id,
        variantSku: `VAR-JEAN-32-${Date.now()}`,
        size: '32',
        color: 'Mavi',
        salePrice: 899.9,
        costPrice: 300.0,
      },
    });
    variantId2 = variant2.id;

    await prisma.barcode.create({
      data: { tenantId, variantId: variant2.id, code: barcode2, type: BarcodeType.EAN13, isPrimary: true },
    });

    // Add initial stock balance of 5 units for Variant 2 at sellableLocation
    await prisma.stockBalance.create({
      data: { tenantId, locationId: sellableLocation.id, variantId: variant2.id, quantity: 5, reservedQty: 0 },
    });
  });

  afterAll(async () => {
    // Cleanup tenant
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" DISABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" DISABLE TRIGGER ALL;`);
      await prisma.tenant.delete({ where: { id: tenantId } });
    } catch (e) {
      console.log('Cleanup warning:', e);
    } finally {
      // Later files share this database and rely on these triggers, so they come back on even when the delete fails.
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ENABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" ENABLE TRIGGER ALL;`);
    }
  });

  it('1. CashRegister & RegisterSession lifecycle (Open -> Check Active -> Close)', async () => {
    // Cashier opens register session with 500 TRY opening cash
    const session = await openRegisterSession(cashierAuth, registerId, 500, 'Sabah vardiyası açılışı');
    expect(session).toBeDefined();
    expect(session.status).toBe(RegisterSessionStatus.OPEN);
    expect(Number(session.openingCash)).toBe(500);

    // Active session check
    const active = await getActiveRegisterSession(cashierAuth, registerId);
    expect(active).toBeDefined();
    expect(active?.id).toBe(session.id);

    // Attempting to open another session on same register should fail
    await expect(openRegisterSession(cashierAuth, registerId, 200)).rejects.toThrow(/halihazırda açık bir oturum/);

    // Close session with 500 TRY closing cash
    const closeRes = await closeRegisterSession(cashierAuth, session.id, 500, 'Vardiya sonu');
    expect(closeRes.session.status).toBe(RegisterSessionStatus.CLOSED);
    expect(closeRes.summary.expectedCash).toBe(500);
    expect(closeRes.summary.difference).toBe(0);
  });

  it('2. Barcode & Product Lookup for POS Terminal', async () => {
    const lookupResults = await lookupPosProduct(cashierAuth, barcode1, registerId);
    expect(lookupResults.length).toBeGreaterThan(0);
    const item = lookupResults[0];
    expect(item.barcode).toBe(barcode1);
    expect(item.productName).toBe('Siyah Oversize Tişört');
    expect(item.size).toBe('M');
    expect(item.unitPrice).toBe(499.9);
    expect(item.activeLocationStock).toBe(10);
    // Cashier cannot view cost price
    expect(item.costPrice).toBeNull();
  });

  it('3. Complete Sale, Atomic Ledger Stock Movement and Document Sequence', async () => {
    // Open fresh register session
    const session = await openRegisterSession(cashierAuth, registerId, 1000);

    const idempotencyKey = `TEST_SALE_KEY_${Date.now()}`;

    // Execute Sale: 2 x Variant1 (499.90 TRY), 1 x Variant2 (899.90 TRY)
    // Grand Total = (2 * 499.90) + (1 * 899.90) = 999.80 + 899.90 = 1899.70 TRY
    const sale = await completeSale(cashierAuth, {
      registerId,
      registerSessionId: session.id,
      idempotencyKey,
      items: [
        { variantId: variantId1, quantity: 2, unitPrice: 499.9, sourceLocationId: sellableLocationId },
        { variantId: variantId2, quantity: 1, unitPrice: 899.9, sourceLocationId: sellableLocationId },
      ],
      payments: [
        { paymentType: 'CASH', amount: 1000.0 },
        { paymentType: 'CREDIT_CARD', amount: 899.7 },
      ],
    });

    expect(sale).toBeDefined();
    expect(sale!.status).toBe(SaleStatus.COMPLETED);
    expect(sale!.saleNumber).toMatch(/^SAL-\d{8}-\d{6}$/);
    expect(Number(sale!.finalAmount)).toBeCloseTo(1899.7, 2);
    expect(sale!.items.length).toEqual(2);
    expect(sale!.payments.length).toEqual(2);

    // Verify Stock Deductions via StockBalance
    const bal1 = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId1 } },
    });
    // Started with 10, sold 2 -> 8 remaining
    expect(bal1?.quantity).toBe(8);

    const bal2 = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId2 } },
    });
    // Started with 5, sold 1 -> 4 remaining
    expect(bal2?.quantity).toBe(4);

    // Verify StockMovement Record created with type SATIS
    const movement = await prisma.stockMovement.findFirst({
      where: { tenantId, saleId: sale!.id },
      include: { items: true },
    });
    expect(movement).toBeDefined();
    expect(movement?.type).toBe(MovementType.SATIS);
    expect(movement?.items.length).toBe(2);
  });

  it('4. Idempotency handling on Complete Sale', async () => {
    const activeSession = await getActiveRegisterSession(cashierAuth, registerId);
    const existingSaleKey = `IDEM_KEY_${Date.now()}`;

    const items = [{ variantId: variantId1, quantity: 1, unitPrice: 499.9, sourceLocationId: sellableLocationId }];
    const payments = [{ paymentType: 'CASH' as const, amount: 499.9 }];

    // First Call
    const sale1 = await completeSale(cashierAuth, {
      registerId,
      registerSessionId: activeSession!.id,
      idempotencyKey: existingSaleKey,
      items,
      payments,
    });

    // Stock should be 8 - 1 = 7
    const bal1 = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId1 } },
    });
    expect(bal1?.quantity).toBe(7);

    // Duplicate Call with same Idempotency Key & Payload
    const sale2 = await completeSale(cashierAuth, {
      registerId,
      registerSessionId: activeSession!.id,
      idempotencyKey: existingSaleKey,
      items,
      payments,
    });

    expect(sale2!.id).toBe(sale1!.id);

    // Stock MUST NOT be deducted twice (remains 7)
    const bal1After = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId1 } },
    });
    expect(bal1After?.quantity).toBe(7);
  });

  it('5. Atomicity & Rollback on Insufficient Stock or Invalid Payment', async () => {
    const activeSession = await getActiveRegisterSession(cashierAuth, registerId);

    // Variant 2 currently has 4 units in stock. Trying to sell 100 units should fail!
    await expect(
      completeSale(cashierAuth, {
        registerId,
        registerSessionId: activeSession!.id,
        idempotencyKey: `FAIL_STOCK_${Date.now()}`,
        items: [{ variantId: variantId2, quantity: 100, unitPrice: 899.9, sourceLocationId: sellableLocationId }],
        payments: [{ paymentType: 'CASH', amount: 89990.0 }],
      })
    ).rejects.toThrow(/Yetersiz stok/);

    // Verify Stock balance remains unchanged (4)
    const bal2 = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId2 } },
    });
    expect(bal2?.quantity).toBe(4);

    // Mismatched payment total should also fail
    await expect(
      completeSale(cashierAuth, {
        registerId,
        registerSessionId: activeSession!.id,
        idempotencyKey: `FAIL_PAYMENT_${Date.now()}`,
        items: [{ variantId: variantId1, quantity: 1, unitPrice: 499.9, sourceLocationId: sellableLocationId }],
        payments: [{ paymentType: 'CASH', amount: 100.0 }], // 100 != 499.90
      })
    ).rejects.toThrow(/Ödeme toplamı.*eşleşmiyor/);
  });

  it('6. Sales Return (Intact -> Sellable Location & Damaged -> Quarantine Location)', async () => {
    const activeSession = await getActiveRegisterSession(cashierAuth, registerId);

    // Complete a sale first: 2 x Variant 2
    const saleToReturn = await completeSale(cashierAuth, {
      registerId,
      registerSessionId: activeSession!.id,
      idempotencyKey: `SALE_RET_TEST_${Date.now()}`,
      items: [{ variantId: variantId2, quantity: 2, unitPrice: 899.9, sourceLocationId: sellableLocationId }],
      payments: [{ paymentType: 'CASH', amount: 1799.8 }],
    });

    const saleItemId = saleToReturn!.items[0].id;

    // Process Return: 1 Intact unit, 1 Damaged unit
    const salesReturn = await processSalesReturn(cashierAuth, {
      saleId: saleToReturn!.id,
      registerId,
      reason: 'Beden Uymadı',
      items: [
        { saleItemId, variantId: variantId2, quantity: 1, isDamaged: false },
        { saleItemId, variantId: variantId2, quantity: 1, isDamaged: true },
      ],
    });

    expect(salesReturn).toBeDefined();
    expect(salesReturn!.returnNumber).toMatch(/^RET-\d{8}-\d{6}$/);

    // Check Sale status updated to RETURNED
    const updatedSale = await prisma.sale.findUnique({ where: { id: saleToReturn!.id } });
    expect(updatedSale?.status).toBe(SaleStatus.RETURNED);

    // Stock for Intact returned item should increase in sellable location
    const sellableBal = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId2 } },
    });
    expect(sellableBal?.quantity).toBeGreaterThan(0);

    // Stock for Damaged returned item should be created/increased in quarantine location
    const quarantineBal = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: quarantineLocationId, variantId: variantId2 } },
    });
    expect(quarantineBal?.quantity).toBe(1);
  });

  it('7. Thermal Receipt Printing Engine & Reprint Log', async () => {
    const history = await getSalesHistory(cashierAuth, { limit: 1 });
    const lastSale = history.items[0];

    const engine = new ReceiptPrintEngine(new BrowserPrintProvider());

    // Initial Print
    const print1 = await engine.printSaleReceipt(cashierAuth, lastSale.id);
    expect(print1.success).toBe(true);
    expect(print1.htmlContent).toContain('DİDİM KIYI EXPORT');
    expect(print1.htmlContent).toContain('Bu çıktı sistem içi satış bilgi belgesidir.');

    // Reprint (Copy)
    const print2 = await engine.printSaleReceipt(cashierAuth, lastSale.id);
    expect(print2.success).toBe(true);
    expect(print2.htmlContent).toContain('*** KOPYA (Baskı #2) ***');

    // Check ReceiptPrintLogs in DB
    const logs = await prisma.receiptPrintLog.findMany({ where: { saleId: lastSale.id } });
    expect(logs.length).toBe(2);
    expect(logs[1].printType).toBe('REPRINT');
  });

  it('8. Concurrency Test: 20 Concurrent Cashiers Selling Remaining 1 Unit Stock', async () => {
    const activeSession = await getActiveRegisterSession(cashierAuth, registerId);

    // Set Variant 1 stock to exactly 1 unit
    await prisma.stockBalance.update({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId1 } },
      data: { quantity: 1, reservedQty: 0 },
    });

    // Launch 20 concurrent sales for 1 unit of Variant 1
    const attempts = Array.from({ length: 20 }, (_, idx) =>
      completeSale(cashierAuth, {
        registerId,
        registerSessionId: activeSession!.id,
        idempotencyKey: `CONCURRENT_SALE_${idx}_${Date.now()}`,
        items: [{ variantId: variantId1, quantity: 1, unitPrice: 499.9, sourceLocationId: sellableLocationId }],
        payments: [{ paymentType: 'CASH', amount: 499.9 }],
      })
    );

    const results = await Promise.allSettled(attempts);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    // EXACTLY ONE sale must succeed
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(19);

    // Final Stock Balance MUST BE 0 (NEVER NEGATIVE!)
    const finalBal = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: sellableLocationId, variantId: variantId1 } },
    });
    expect(finalBal?.quantity).toBe(0);
  });
});

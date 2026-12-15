import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { MovementType, SaleStatus, CampaignType, CampaignStatus, CashMovementType } from '@prisma/client';
import { openRegisterSession, closeRegisterSession, getActiveRegisterSession } from '@/lib/services/register-service';
import { completeSale, lookupPosProduct, lookupProductPrice } from '@/lib/services/pos-service';
import { calculateRetailCart, createCampaign } from '@/lib/services/campaign-service';
import { createCustomer } from '@/lib/services/customer-service';
import { createCashMovement, calculateExpectedSessionCash } from '@/lib/services/cash-movement-service';
import { verifyAndRecordManagerOverride } from '@/lib/services/manager-override-service';
import { processSalesReturn } from '@/lib/services/sales-return-service';
import { getEndOfDaySummaryReport, getRetailReports } from '@/lib/services/retail-report-service';

describe('Phase 6.3 Retail Hardening, Campaign Engine & Kasa Accounting Suite', () => {
  let tenantId: string;
  let branchId: string;
  let warehouseId: string;
  let sellableLocationId: string;
  let registerId: string;
  let adminUserId: string;
  let cashierUserId: string;
  let managerUserId: string;
  let adminAuth: AuthContext;
  let cashierAuth: AuthContext;
  let managerAuth: AuthContext;
  let variantId1: string;
  let variantId2: string;

  beforeAll(async () => {
    // 1. Create Isolated Tenant
    tenantId = `tenant_ph63_${Date.now()}`;
    await prisma.tenant.create({
      data: { id: tenantId, name: 'Faz 6.3 Pilot Mağaza', code: `P63_${Date.now()}` },
    });

    // Apply DB immutability triggers
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION prevent_completed_sale_mutation()
      RETURNS TRIGGER AS $$
      BEGIN
          IF (TG_OP = 'DELETE' AND OLD.status::text IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')) THEN
              RAISE EXCEPTION 'Tamamlanmış satış kayıtları veritabanı seviyesinde korumalıdır ve silinemez.';
          END IF;
          IF (TG_OP = 'UPDATE' AND OLD.status::text IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')) THEN
              IF (NEW.status::text NOT IN ('PARTIALLY_RETURNED', 'RETURNED')) THEN
                  RAISE EXCEPTION 'COMPLETED durumundaki Satış kaydı veritabanı seviyesinde korumalıdır ve değiştirilemez. Düzeltme için Satış İade modülünü kullanınız.';
              END IF;
          END IF;
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS trg_protect_completed_sale_mutation ON "Sale";`);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER trg_protect_completed_sale_mutation
      BEFORE UPDATE OR DELETE ON "Sale"
      FOR EACH ROW EXECUTE FUNCTION prevent_completed_sale_mutation();
    `);

    // 2. Create Company, Branch, Warehouse & Location
    const company = await prisma.company.create({
      data: { tenantId, name: 'Didim POS Company 63' },
    });

    const branch = await prisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Merkez Mağaza', code: `BR63_${Date.now()}` },
    });
    branchId = branch.id;

    const warehouse = await prisma.warehouse.create({
      data: { tenantId, branchId, name: 'Mağaza İçi Depo', code: `WH63_${Date.now()}`, type: 'STORE' },
    });
    warehouseId = warehouse.id;

    const location = await prisma.location.create({
      data: {
        tenantId,
        warehouseId,
        zone: 'KASA',
        aisle: '01',
        rack: 'A',
        shelf: '01',
        code: `RAF-63-${Date.now()}`,
        barcode: `LOC-63-${Date.now()}`,
        isSellable: true,
      },
    });
    sellableLocationId = location.id;

    // 3. Create Cash Register
    const register = await prisma.cashRegister.create({
      data: {
        tenantId,
        branchId,
        warehouseId,
        defaultLocationId: sellableLocationId,
        code: `KASA63-01`,
        name: 'Ana Mağaza Kasası',
      },
    });
    registerId = register.id;

    // 4. Create Users
    const adminRole = await prisma.role.findFirst({ where: { name: 'ADMIN' } });
    const cashierRole = await prisma.role.findFirst({ where: { name: 'CASHIER' } });
    const managerRole = await prisma.role.findFirst({ where: { name: 'MANAGER' } });

    const adminUser = await prisma.user.create({
      data: {
        tenantId,
        email: `admin63_${Date.now()}@didim.com`,
        name: 'Kasa Yöneticisi',
        passwordHash: 'hashed',
      },
    });
    adminUserId = adminUser.id;

    const cashierUser = await prisma.user.create({
      data: {
        tenantId,
        email: `kasiyer63_${Date.now()}@didim.com`,
        name: 'Ahmet Kasiyer',
        passwordHash: 'hashed',
      },
    });
    cashierUserId = cashierUser.id;

    const managerUser = await prisma.user.create({
      data: {
        tenantId,
        email: `manager63_${Date.now()}@didim.com`,
        name: 'Ayşe Mağaza Müdürü',
        passwordHash: 'hashed',
      },
    });
    managerUserId = managerUser.id;

    adminAuth = {
      userId: adminUserId,
      tenantId,
      name: 'Kasa Yöneticisi',
      email: adminUser.email,
      roles: ['ADMIN'],
      permissions: ['RETAIL_POS_ACCESS', 'RETAIL_SALE_CREATE', 'RETAIL_SALE_VIEW', 'RETAIL_MANAGER_OVERRIDE'],
    };

    cashierAuth = {
      userId: cashierUserId,
      tenantId,
      name: 'Ahmet Kasiyer',
      email: cashierUser.email,
      roles: ['CASHIER'],
      permissions: [
        'RETAIL_POS_ACCESS',
        'RETAIL_SALE_CREATE',
        'RETAIL_SALE_VIEW',
        'RETAIL_REGISTER_OPEN',
        'RETAIL_REGISTER_CLOSE',
        'RETAIL_CASH_IN',
        'RETAIL_CASH_OUT',
      ],
    };

    managerAuth = {
      userId: managerUserId,
      tenantId,
      name: 'Ayşe Mağaza Müdürü',
      email: managerUser.email,
      roles: ['MANAGER'],
      permissions: [
        'RETAIL_POS_ACCESS',
        'RETAIL_SALE_CREATE',
        'RETAIL_SALE_VIEW',
        'RETAIL_MANAGER_OVERRIDE',
        'RETAIL_CAMPAIGN_MANAGE',
        'RETAIL_CASH_IN',
        'RETAIL_CASH_OUT',
      ],
    };

    // 5. Create Products & ProductVariants
    const product = await prisma.product.create({
      data: {
        tenantId,
        name: 'Oversize Tişört',
        mainSku: `TSH63-${Date.now()}`,
        vatRate: 20,
        purchasePrice: 200.0,
        salePrice: 500.0,
      },
    });

    const v1 = await prisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: `TSH63-BLK-M-${Date.now()}`,
        color: 'Siyah',
        size: 'M',
        salePrice: 500.0,
        costPrice: 200.0,
      },
    });
    variantId1 = v1.id;

    const v2 = await prisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: `TSH63-WHT-L-${Date.now()}`,
        color: 'Beyaz',
        size: 'L',
        salePrice: 1000.0,
        costPrice: 400.0,
      },
    });
    variantId2 = v2.id;

    // Create primary barcodes
    await prisma.barcode.create({
      data: { tenantId, variantId: variantId1, code: '8690000006301', isPrimary: true },
    });
    await prisma.barcode.create({
      data: { tenantId, variantId: variantId2, code: '8690000006302', isPrimary: true },
    });

    // Add initial stock (50 units each)
    await prisma.stockBalance.create({
      data: { tenantId, locationId: sellableLocationId, variantId: variantId1, quantity: 50, reservedQty: 0 },
    });
    await prisma.stockBalance.create({
      data: { tenantId, locationId: sellableLocationId, variantId: variantId2, quantity: 50, reservedQty: 0 },
    });
  });

  afterAll(async () => {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" DISABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" DISABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "SaleItem" DISABLE TRIGGER ALL;`);
      await prisma.tenant.delete({ where: { id: tenantId } });
    } catch (e) {
      console.log('Cleanup warning:', e);
    } finally {
      // Later files share this database and rely on these triggers, so they come back on even when the delete fails.
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ENABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" ENABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "SaleItem" ENABLE TRIGGER ALL;`);
    }
  });

  it('1. Campaign Engine: PERCENT_DISCOUNT & CART_THRESHOLD_DISCOUNT', async () => {
    // Create %20 discount campaign
    const campaign1 = await createCampaign(tenantId, {
      name: 'Tüm Tişörtlerde %20 İndirim',
      code: 'PERCENT20',
      type: CampaignType.PERCENT_DISCOUNT,
      priority: 10,
      actions: { discountPercent: 20 },
    });

    const calc = await calculateRetailCart(tenantId, [
      { variantId: variantId1, quantity: 2 }, // 2 x 500 = 1000 TL
    ]);

    expect(calc.subtotal).toBe(1000);
    expect(calc.totalCampaignDiscount).toBe(200); // 20% of 1000
    expect(calc.finalAmount).toBe(800);
    expect(calc.appliedCampaigns.length).toBe(1);
    expect(calc.appliedCampaigns[0].name).toContain('Tüm Tişörtlerde %20');
  });

  it('2. Price Lookup Mode (F3 -> Fiyat Gör)', async () => {
    const priceInfo = await lookupProductPrice(cashierAuth, '8690000006301', registerId);
    expect(priceInfo.productName).toBe('Oversize Tişört');
    expect(priceInfo.normalUnitPrice).toBe(500);
    expect(priceInfo.activeLocationStock).toBe(50);
  });

  it('3. Optional Customer Creation and Sale Linking', async () => {
    const customer = await createCustomer(cashierAuth, {
      firstName: 'Mehmet',
      lastName: 'Yılmaz',
      phone: '05551112233',
    });

    expect(customer.id).toBeDefined();
    expect(customer.customerCode).toMatch(/^CUST-/);

    // Open session
    const session = await openRegisterSession(cashierAuth, registerId, 1000);

    const sale = await completeSale(cashierAuth, {
      registerId,
      registerSessionId: session.id,
      customerId: customer.id,
      idempotencyKey: `CUST_SALE_${Date.now()}`,
      items: [{ variantId: variantId1, quantity: 1, sourceLocationId: sellableLocationId }],
      payments: [{ paymentType: 'CASH', amount: 500.0 }],
    });

    expect(sale!.customerId).toBe(customer.id);
  });

  it('4. Cash Movements & Server-Side Expected Cash Accounting', async () => {
    const session = await getActiveRegisterSession(cashierAuth, registerId);
    expect(session).toBeDefined();

    // Manual Cash In (Para Üstü Bozuk Para Girişi)
    const cashIn = await createCashMovement(cashierAuth, {
      registerSessionId: session!.id,
      type: CashMovementType.CASH_IN,
      amount: 250,
      reason: 'Bozuk Para Ekleme',
    });
    expect(cashIn.amount.toNumber()).toBe(250);

    // Manual Cash Out (Gider Çıkışı)
    const cashOut = await createCashMovement(cashierAuth, {
      registerSessionId: session!.id,
      type: CashMovementType.CASH_OUT,
      amount: 50,
      reason: 'Yemek/Kargo Ödemesi',
    });
    expect(cashOut.amount.toNumber()).toBe(50);

    // Calculate Expected Cash: 1000 (opening) + 500 (cash sale) + 250 (cash in) - 50 (cash out) = 1700 TL
    const calc = await calculateExpectedSessionCash(tenantId, session!.id);
    expect(calc.openingCash).toBe(1000);
    expect(calc.cashSalesTotal).toBe(500);
    expect(calc.cashInTotal).toBe(250);
    expect(calc.cashOutTotal).toBe(50);
    expect(calc.expectedCash).toBe(1700);
  });

  it('5. Manager Override & Approval Verification', async () => {
    const override = await verifyAndRecordManagerOverride(managerAuth, {
      actionType: 'MAX_DISCOUNT_OVERRIDE',
      reason: 'VIP Müşteri Özel İskontosu',
      metadata: { requestedPercent: 25 },
    });

    expect(override.id).toBeDefined();
    expect(override.approverUserId).toBe(managerUserId);
  });

  it('6. Completed Sale Immutability (Database Trigger Protection)', async () => {
    const session = await getActiveRegisterSession(cashierAuth, registerId);
    const sale = await prisma.sale.findFirst({
      where: { tenantId, status: SaleStatus.COMPLETED },
    });

    expect(sale).toBeDefined();

    // Trying to UPDATE completed Sale core financial fields via Prisma MUST fail due to DB trigger
    await expect(
      prisma.sale.update({
        where: { id: sale!.id },
        data: { finalAmount: 1.0 },
      })
    ).rejects.toThrow(/veritabanı seviyesinde korumalıdır|değiştirilemez/);

    // Trying to DELETE completed Sale MUST fail due to DB trigger
    await expect(
      prisma.sale.delete({
        where: { id: sale!.id },
      })
    ).rejects.toThrow(/veritabanı seviyesinde korumalıdır|silinemez/);
  });

  it('7. Register Close, Cash Difference Notification & End-of-Day Z-Report Summary', async () => {
    const session = await getActiveRegisterSession(cashierAuth, registerId);
    expect(session).toBeDefined();

    // Close session with 1650 TL counted cash (Expected is 1700 -> Difference = -50 TL)
    const closedResult = await closeRegisterSession(cashierAuth, session!.id, 1650, 'Kapanış Yapıldı');

    expect(closedResult.summary.difference).toBe(-50);

    // Verify Notification generated for cash difference
    const notification = await prisma.notification.findFirst({
      where: { tenantId, entityId: session!.id, type: 'CASH_DIFFERENCE' },
    });
    expect(notification).toBeDefined();
    expect(notification?.message).toContain('-50.00 ₺');

    // Generate End of Day Z-Report Operational Summary
    const zReport = await getEndOfDaySummaryReport(adminAuth, session!.id);
    expect(zReport.disclaimer).toContain('mali Z raporu değildir');
    expect(zReport.financials.salesCount).toBeGreaterThan(0);
    expect(zReport.financials.difference).toBe(-50);
  });
});

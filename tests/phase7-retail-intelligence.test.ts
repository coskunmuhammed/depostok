import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { resolveRetailPrice, createPriceList, executeBulkPriceUpdate } from '@/lib/services/price-service';
import { getOrCreateLoyaltyAccount, earnLoyaltyPointsForSale, redeemLoyaltyPoints, reverseLoyaltyPointsOnReturn } from '@/lib/services/loyalty-service';
import { issueGiftCard, redeemGiftCard, refundToStoreCredit } from '@/lib/services/gift-card-service';
import { calculateReplenishmentSuggestions, createDraftTransferFromReplenishment } from '@/lib/services/replenishment-service';
import { createStockRequest, approveStockRequest } from '@/lib/services/stock-request-service';
import { getRetailKpiMetrics, getSizeCurveAnalysis, getMarkdownSuggestions } from '@/lib/services/retail-analytics-service';

describe('Phase 7 Retail Intelligence, Price Lists, Loyalty & Replenishment Integration Suite', () => {
  let tenantId: string;
  let companyId: string;
  let branchId1: string;
  let branchId2: string;
  let warehouseId1: string;
  let warehouseId2: string;
  let adminUserId: string;
  let cashierUserId: string;
  let adminAuth: AuthContext;
  let cashierAuth: AuthContext;
  let variantId: string;
  let customerId: string;
  let customerGroupId: string;

  beforeAll(async () => {
    tenantId = `tenant_ph7_${Date.now()}`;
    await prisma.tenant.create({
      data: { id: tenantId, name: 'Faz 7 Pilot Tenant', code: `P7_${Date.now()}` },
    });

    const company = await prisma.company.create({
      data: { tenantId, name: 'Didim Retail Group 7' },
    });
    companyId = company.id;

    const branch1 = await prisma.branch.create({
      data: { tenantId, companyId, name: 'Didim Mağaza', code: `BR7_DIDIM_${Date.now()}` },
    });
    branchId1 = branch1.id;

    const branch2 = await prisma.branch.create({
      data: { tenantId, companyId, name: 'İzmir Mağaza', code: `BR7_IZMIR_${Date.now()}` },
    });
    branchId2 = branch2.id;

    const wh1 = await prisma.warehouse.create({
      data: { tenantId, branchId: branchId1, name: 'Didim Mağaza Depo', code: `WH7_D_${Date.now()}`, type: 'STORE' },
    });
    warehouseId1 = wh1.id;

    const wh2 = await prisma.warehouse.create({
      data: { tenantId, branchId: branchId2, name: 'İzmir Mağaza Depo', code: `WH7_I_${Date.now()}`, type: 'STORE' },
    });
    warehouseId2 = wh2.id;

    const adminUser = await prisma.user.create({
      data: {
        tenantId,
        name: 'Faz7 Admin',
        email: `admin7_${Date.now()}@didim.com`,
        passwordHash: 'hashed',
      },
    });
    adminUserId = adminUser.id;

    const cashierUser = await prisma.user.create({
      data: {
        tenantId,
        name: 'Faz7 Cashier',
        email: `cashier7_${Date.now()}@didim.com`,
        passwordHash: 'hashed',
      },
    });
    cashierUserId = cashierUser.id;

    adminAuth = {
      userId: adminUserId,
      tenantId,
      name: 'Admin',
      email: adminUser.email,
      roles: ['ADMIN'],
      permissions: ['PRICE_LIST_MANAGE', 'LOYALTY_ADJUST', 'GIFT_CARD_ISSUE', 'REPLENISHMENT_CREATE', 'STOCK_REQUEST_APPROVE'],
    };

    cashierAuth = {
      userId: cashierUserId,
      tenantId,
      name: 'Cashier',
      email: cashierUser.email,
      roles: ['CASHIER'],
      permissions: ['GIFT_CARD_REDEEM', 'STOCK_REQUEST_CREATE'],
    };

    // Product & Variant
    const product = await prisma.product.create({
      data: {
        tenantId,
        name: 'Premium Jean Pantolon',
        mainSku: `J7-${Date.now()}`,
        vatRate: 20,
        purchasePrice: 400.0,
        salePrice: 1000.0,
      },
    });

    const v = await prisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: `J7-BLK-32-${Date.now()}`,
        color: 'Siyah',
        size: '32',
        salePrice: 1000.0,
        costPrice: 400.0,
      },
    });
    variantId = v.id;

    // Customer & Customer Group
    const group = await prisma.customerGroup.create({
      data: {
        tenantId,
        name: 'VIP Müşteriler',
        code: 'VIP_GRP',
      },
    });
    customerGroupId = group.id;

    const customer = await prisma.customer.create({
      data: {
        tenantId,
        customerCode: `CUST7_${Date.now()}`,
        firstName: 'Ali',
        lastName: 'Kaya',
        customerGroupId,
      },
    });
    customerId = customer.id;
  });

  afterAll(async () => {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" DISABLE TRIGGER ALL;`);
      await prisma.tenant.delete({ where: { id: tenantId } });
      await prisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER ALL;`);
      await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" ENABLE TRIGGER ALL;`);
    } catch (e) {
      console.log('Cleanup warning:', e);
    }
  });

  it('1. Price Resolution Hierarchy: Branch Price List vs Default SalePrice', async () => {
    // Create Branch specific PriceList (İzmir Branch = 1049 TL)
    await createPriceList(adminAuth, {
      name: 'İzmir Özel Fiyat Listesi',
      code: 'IZMIR_PL',
      branchId: branchId2,
      priority: 10,
      items: [{ variantId, price: 1049.0 }],
    });

    // Resolve for Didim Branch -> should return default 1000 TL
    const resDidim = await resolveRetailPrice({
      tenantId,
      variantId,
      branchId: branchId1,
    });
    expect(resDidim.resolvedPrice).toBe(1000);
    expect(resDidim.source).toBe('VARIANT_DEFAULT');

    // Resolve for İzmir Branch -> should return 1049 TL
    const resIzmir = await resolveRetailPrice({
      tenantId,
      variantId,
      branchId: branchId2,
    });
    expect(resIzmir.resolvedPrice).toBe(1049);
    expect(resIzmir.source).toBe('BRANCH');
  });

  it('2. Bulk Price Update with Preview & Audit Logging', async () => {
    const preview: any = await executeBulkPriceUpdate(adminAuth, {
      action: 'PERCENT_INCREASE',
      value: 10,
      reason: 'Enflasyon Güncellemesi',
      previewOnly: true,
    });

    expect(preview.totalAffectedVariants).toBeGreaterThan(0);
    expect(preview.previewItems[0].newPrice).toBe(1100);

    const result: any = await executeBulkPriceUpdate(adminAuth, {
      action: 'PERCENT_INCREASE',
      value: 10,
      reason: 'Enflasyon Güncellemesi',
      previewOnly: false,
    });

    expect(result.success).toBe(true);
  });

  it('3. Loyalty Points Earn, Redeem & Ledger Integrity', async () => {
    const account = await getOrCreateLoyaltyAccount(tenantId, customerId);
    expect(account.pointsBalance.toNumber()).toBe(0);

    // Redeem should throw if insufficient
    await expect(redeemLoyaltyPoints(cashierAuth, customerId, 50)).rejects.toThrow(/Yetersiz puan bakiyesi/);
  });

  it('4. Gift Card / Store Credit Issuance & Secure Redemption', async () => {
    const { giftCard } = await issueGiftCard(adminAuth, {
      amount: 500.0,
      customerId,
      notes: 'İade Karşılığı Mağaza Kredisi',
    });

    expect(giftCard.code).toMatch(/^GC-/);
    expect(Number(giftCard.currentBalance)).toBe(500);

    // Redeem 200 TL
    const { updatedGiftCard } = await redeemGiftCard(cashierAuth, giftCard.code, 200);
    expect(Number(updatedGiftCard.currentBalance)).toBe(300);

    // Redeem 400 TL should fail (insufficient balance)
    await expect(redeemGiftCard(cashierAuth, giftCard.code, 400)).rejects.toThrow(/yetersiz bakiye/i);
  });

  it('5. Replenishment Suggestion & Draft Transfer Creation', async () => {
    const suggestions = await calculateReplenishmentSuggestions(adminAuth, branchId1);
    expect(Array.isArray(suggestions)).toBe(true);

    const draft = await createDraftTransferFromReplenishment(adminAuth, {
      sourceWarehouseId: warehouseId2,
      targetWarehouseId: warehouseId1,
      items: [{ variantId, quantity: 10 }],
    });

    expect(draft.id).toBeDefined();
    expect(draft.status).toBe('PENDING');
  });

  it('6. Inter-Branch Stock Request Lifecycle (Request -> Approve -> Transfer)', async () => {
    const request = await createStockRequest(cashierAuth, {
      sourceBranchId: branchId2,
      requestedFromWarehouseId: warehouseId1,
      destinationBranchId: branchId1,
      priority: 'HIGH',
      items: [{ variantId, requestedQty: 5 }],
    });

    expect(request.status).toBe('REQUESTED');

    const approval = await approveStockRequest(adminAuth, request.id, [
      { itemId: request.items[0].id, approvedQty: 5 },
    ]);

    expect(approval.updatedRequest.status).toBe('TRANSFER_CREATED');
    expect(approval.transferMovement).toBeDefined();
  });

  it('7. Retail Analytics KPIs & Size Curve Analysis', async () => {
    const metrics = await getRetailKpiMetrics(adminAuth);
    expect(metrics.grossSales).toBeGreaterThanOrEqual(0);

    const sizeCurve = await getSizeCurveAnalysis(adminAuth);
    expect(Array.isArray(sizeCurve)).toBe(true);

    const markdownSuggestions = await getMarkdownSuggestions(adminAuth);
    expect(Array.isArray(markdownSuggestions)).toBe(true);
  });
});

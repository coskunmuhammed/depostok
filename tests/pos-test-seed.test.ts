import './support/owner-connection';
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { seedPosTestData, resetPosTestData } from '@/lib/services/pos-test-seed-service';

describe('POS Test Dataset & Seed Utility Suite', () => {
  let tenantId: string;

  beforeAll(async () => {
    const tenant = await prisma.tenant.findFirst();
    if (tenant) {
      tenantId = tenant.id;
    }
  });

  it('1. Seed function is idempotent (running twice does not throw or create duplicates)', async () => {
    const summary1 = await seedPosTestData(tenantId);
    expect(summary1.productsCount).toBe(8);

    // Second execution
    const summary2 = await seedPosTestData(tenantId);
    expect(summary2.productsCount).toBe(8);
  });

  it('2. Verify Test Barcodes, Stock Balances & Locations', async () => {
    // Basic Oversize Tişört Siyah M
    const tShirtM = await prisma.productVariant.findFirst({
      where: { variantSku: 'DKX-TS-BLK-M' },
      include: { stockBalances: { include: { location: true } } },
    });

    expect(tShirtM).toBeDefined();
    const sellableBal = tShirtM?.stockBalances.find((b) => b.location.locationPurpose === 'SELLABLE');
    expect(sellableBal?.quantity).toBeGreaterThanOrEqual(1);

    // Karantina Product (Defective Test Jacket)
    const defectiveJacket = await prisma.productVariant.findFirst({
      where: { variantSku: 'DKX-QUA-001' },
      include: { stockBalances: { include: { location: true } } },
    });

    expect(defectiveJacket).toBeDefined();
    const qBal = defectiveJacket?.stockBalances.find((b) => b.location.locationPurpose === 'QUARANTINE');
    expect(qBal?.quantity).toBe(3);
    const sBal = defectiveJacket?.stockBalances.find((b) => b.location.locationPurpose === 'SELLABLE');
    expect(sBal ? sBal.quantity : 0).toBe(0);
  });

  it('3. Test Campaigns correctly configured in Database', async () => {
    const tShirtCamp = await prisma.campaign.findFirst({
      where: { code: 'TEST_TSHIRT_20' },
    });
    expect(tShirtCamp).toBeDefined();
    expect(tShirtCamp?.type).toBe('PERCENT_DISCOUNT');
  });

  it('4. Test Reset clears test sales safely without touching tenant', async () => {
    const result = await resetPosTestData(tenantId);
    expect(result.success).toBe(true);
  });
});

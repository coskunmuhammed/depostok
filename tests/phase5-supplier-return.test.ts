import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, SupplierReturnStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createSupplierReturn, completeSupplierReturn } from '../src/lib/services/supplier-return-service';
import { executeStockMovement } from '../src/lib/services/ledger-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 5 Supplier Return Integration Test Suite', () => {
  let tenantId: string;
  let supplierId: string;
  let warehouseId: string;
  let locationId: string;
  let userId: string;
  let variantId: string;

  beforeAll(async () => {
    // 1. Create clean tenant
    const tenant = await superuserPrisma.tenant.create({
      data: {
        name: 'Phase 5 SRT Tenant Test',
        code: 'TENANT-SRT-' + Date.now(),
      },
    });
    tenantId = tenant.id;

    // 2. Create supplier
    const supplier = await superuserPrisma.supplier.create({
      data: {
        tenantId,
        company: 'Fasason İmalat A.Ş.',
        contact: 'Ali Can',
        email: 'ali@fason.com',
      },
    });
    supplierId = supplier.id;

    // 3. Create company, branch, warehouse, location
    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'Test Mağazacılık A.Ş.' },
    });

    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Didim Şube', code: 'SUBE-SRT-' + Date.now() },
    });

    const warehouse = await superuserPrisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: 'WH-SRT-' + Date.now() },
    });
    warehouseId = warehouse.id;

    const location = await superuserPrisma.location.create({
      data: {
        tenantId,
        warehouseId,
        zone: 'B',
        aisle: '02',
        rack: '02',
        shelf: '02',
        code: 'B-02-02-02',
        barcode: 'LOC-SRT-B02-' + Date.now(),
      },
    });
    locationId = location.id;

    // 4. Create user
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await superuserPrisma.user.create({
      data: {
        tenantId,
        name: 'İade Sorumlusu',
        email: 'iade@test.com',
        passwordHash,
      },
    });
    userId = user.id;

    // 5. Create product and variant
    const product = await superuserPrisma.product.create({
      data: {
        tenantId,
        name: 'Deri Ceket',
        mainSku: 'CKT-DERI-' + Date.now(),
        purchasePrice: 500.0,
        salePrice: 1200.0,
      },
    });

    const variant = await superuserPrisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: 'CKT-DERI-L-BLK-' + Date.now(),
        size: 'L',
        color: 'Siyah',
        costPrice: 500.0,
        salePrice: 1200.0,
      },
    });
    variantId = variant.id;

    // 6. Pre-stock location with 20 items via MAL_KABUL
    await executeStockMovement(superuserPrisma, {
      tenantId,
      userId,
      type: 'MAL_KABUL',
      targetWarehouseId: warehouseId,
      documentNo: 'MAL-SETUP-' + Date.now(),
      items: [
        {
          variantId,
          targetLocationId: locationId,
          quantity: 20,
          unitPrice: 500.0,
        },
      ],
    });
  });

  afterAll(async () => {
    if (tenantId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceipt" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceiptItem" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "SupplierReturn" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "MatchResultSnapshot" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "PurchaseOrder" DISABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER ALL;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovementItem" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceipt" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "GoodsReceiptItem" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "SupplierReturn" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "MatchResultSnapshot" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "PurchaseOrder" ENABLE TRIGGER ALL;`);
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER ALL;`);
    }
    await superuserPrisma.$disconnect();
  });

  it('1. Should complete SupplierReturn and deduct stock via TEDARIKCI_IADE ledger movement', async () => {
    const srt = await createSupplierReturn(tenantId, userId, {
      supplierId,
      warehouseId,
      reason: 'Hatalı Dikiş & Kalite Standardı Uyumsuzluğu',
      items: [
        {
          variantId,
          sourceLocationId: locationId,
          quantity: 5,
          unitCostSnapshot: 500.0,
          reason: 'Defolu fermuar',
        },
      ],
    });

    expect(srt.status).toBe(SupplierReturnStatus.DRAFT);
    expect(srt.returnNumber).toMatch(/^SRT-\d{8}-\d{6}$/);

    const completed = await completeSupplierReturn(tenantId, userId, srt.id);
    expect(completed.status).toBe(SupplierReturnStatus.COMPLETED);

    // Verify stock balance reduced from 20 to 15
    const balance = await superuserPrisma.stockBalance.findFirst({
      where: { locationId, variantId },
    });
    expect(balance?.quantity).toBe(15);
  });
});

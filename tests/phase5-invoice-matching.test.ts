import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, InvoiceStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createPurchaseOrder, approvePurchaseOrder } from '../src/lib/services/purchase-order-service';
import { createGoodsReceipt, completeGoodsReceipt } from '../src/lib/services/goods-receipt-service';
import { createInvoiceRecord, matchSupplierInvoice } from '../src/lib/services/invoice-matching-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 5 Three-Way Invoice Matching Integration Test Suite', () => {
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
        name: 'Phase 5 Invoice Tenant Test',
        code: 'TENANT-INV-' + Date.now(),
      },
    });
    tenantId = tenant.id;

    // 2. Create supplier
    const supplier = await superuserPrisma.supplier.create({
      data: {
        tenantId,
        company: 'Konfeksiyon Tedarik A.Ş.',
        contact: 'Kaya Tunç',
        email: 'kaya@konfeksiyon.com',
      },
    });
    supplierId = supplier.id;

    // 3. Create company, branch, warehouse, location
    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'Test Mağazacılık A.Ş.' },
    });

    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Didim Şube', code: 'SUBE-INV-' + Date.now() },
    });

    const warehouse = await superuserPrisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: 'WH-INV-' + Date.now() },
    });
    warehouseId = warehouse.id;

    const location = await superuserPrisma.location.create({
      data: {
        tenantId,
        warehouseId,
        zone: 'C',
        aisle: '03',
        rack: '03',
        shelf: '03',
        code: 'C-03-03-03',
        barcode: 'LOC-INV-C03-' + Date.now(),
      },
    });
    locationId = location.id;

    // 4. Create user
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await superuserPrisma.user.create({
      data: {
        tenantId,
        name: 'Muhasebe Sorumlusu',
        email: 'muhasebe@test.com',
        passwordHash,
      },
    });
    userId = user.id;

    // 5. Create product and variant
    const product = await superuserPrisma.product.create({
      data: {
        tenantId,
        name: 'Erkek Jean Pantolon',
        mainSku: 'PNT-JEAN-' + Date.now(),
        purchasePrice: 180.0,
        salePrice: 399.9,
      },
    });

    const variant = await superuserPrisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: 'PNT-JEAN-32-BLU-' + Date.now(),
        size: '32',
        color: 'Mavi',
        costPrice: 180.0,
        salePrice: 399.9,
      },
    });
    variantId = variant.id;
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

  it('1. Should perform item-level matching and return MATCHED when PO, Receipt and Invoice agree', async () => {
    // 1. PO for 10 items at 180.0
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [{ variantId, orderedQuantity: 10, unitCost: 180.0 }],
    });
    await approvePurchaseOrder(tenantId, userId, po.id);

    // 2. Receipt for 10 items accepted
    const grn = await createGoodsReceipt(tenantId, userId, {
      supplierId,
      purchaseOrderId: po.id,
      warehouseId,
      deliveryNoteNumber: 'IRS-MATCH-1',
      items: [
        {
          variantId,
          purchaseOrderItemId: po.items[0].id,
          targetLocationId: locationId,
          deliveredQuantity: 10,
          acceptedQuantity: 10,
          unitCostSnapshot: 180.0,
        },
      ],
    });
    await completeGoodsReceipt(tenantId, userId, { receiptId: grn.id, idempotencyKey: 'KEY-MATCH-1' });

    // 3. Invoice for 10 items at 180.0
    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MATCH-1',
      supplierId,
      purchaseOrderId: po.id,
      goodsReceiptId: grn.id,
      invoiceDate: new Date(),
      items: [
        {
          purchaseOrderItemId: po.items[0].id,
          goodsReceiptItemId: grn.items[0].id,
          variantId,
          invoicedQuantity: 10,
          unitPrice: 180.0,
        },
      ],
    });

    // 4. Run matchSupplierInvoice
    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.MATCHED);
    expect(result.snapshot.quantityDifference).toBe(0);
  });

  it('2. Should detect PRICE_MISMATCH when invoice unit price differs from PO/Receipt unit cost', async () => {
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [{ variantId, orderedQuantity: 10, unitCost: 180.0 }],
    });
    await approvePurchaseOrder(tenantId, userId, po.id);

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MISMATCH-PRICE-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [
        {
          purchaseOrderItemId: po.items[0].id,
          variantId,
          invoicedQuantity: 10,
          unitPrice: 220.0, // Differing price 220 vs 180
        },
      ],
    });

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.PRICE_MISMATCH);
  });
});

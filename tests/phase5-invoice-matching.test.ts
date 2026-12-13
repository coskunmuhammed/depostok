import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, InvoiceStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createPurchaseOrder, approvePurchaseOrder } from '../src/lib/services/purchase-order-service';
import { createGoodsReceipt, completeGoodsReceipt } from '../src/lib/services/goods-receipt-service';
import { createInvoiceRecord, matchSupplierInvoice, DEFAULT_MATCHING_POLICY } from '../src/lib/services/invoice-matching-service';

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
    // VAT at the agreed 20% on the invoiced 2200.00 base is what the invoice charges, so the price
    // difference is not also a VAT difference; the bill is 2640.00 against the expected 2160.00.
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('0.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('480.00');
  });

  async function approvedOrder(items: Array<{ variantId: string; orderedQuantity: number; unitCost: number; vatRate: number; discountAmount?: number }>) {
    const po = await createPurchaseOrder(tenantId, userId, { supplierId, warehouseId, items });
    await approvePurchaseOrder(tenantId, userId, po.id);
    return po;
  }

  it('3. Should detect TAX_MISMATCH and record the real VAT and total differences when the invoice charges a different VAT rate', async () => {
    const po = await approvedOrder([{ variantId, orderedQuantity: 10, unitCost: 180.0, vatRate: 20 }]);

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MISMATCH-TAX-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [{ purchaseOrderItemId: po.items[0].id, variantId, invoicedQuantity: 10, unitPrice: 180.0, vatRate: 10 }],
    });

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.TAX_MISMATCH);
    // 180.00 VAT charged against 360.00 at the agreed 20%; 1980.00 billed against 2160.00.
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('-180.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('-180.00');
  });

  it('4. Should report MULTIPLE_MISMATCH when both the VAT rate and the unit price differ', async () => {
    const po = await approvedOrder([{ variantId, orderedQuantity: 10, unitCost: 180.0, vatRate: 20 }]);

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MISMATCH-TAX-PRICE-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [{ purchaseOrderItemId: po.items[0].id, variantId, invoicedQuantity: 10, unitPrice: 200.0, vatRate: 10 }],
    });

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.MULTIPLE_MISMATCH);
    // 200.00 VAT charged against 400.00 at 20% on the invoiced 2000.00 base; 2200.00 billed against 2160.00.
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('-200.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('40.00');
  });

  it('5. Should keep a correct multi-line invoice MATCHED with zero differences despite cent rounding', async () => {
    const { productId } = await superuserPrisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    const extraVariants = [];
    for (const size of ['30', '34', '36']) {
      extraVariants.push(
        await superuserPrisma.productVariant.create({
          data: {
            tenantId,
            productId,
            variantSku: `PNT-JEAN-${size}-BLU-${Date.now()}`,
            size,
            color: 'Mavi',
            costPrice: 180.0,
            salePrice: 399.9,
          },
        })
      );
    }
    // Each line's VAT has a third decimal that storage rounds away (46.634, 4.494, 5.434, 7.984): the stored
    // lines add up to 64.53 while the invoice header holds 64.55.
    const lines = [
      { variantId, quantity: 7, price: 33.31, vatRate: 20 },
      { variantId: extraVariants[0].id, quantity: 3, price: 14.98, vatRate: 10 },
      { variantId: extraVariants[1].id, quantity: 11, price: 2.47, vatRate: 20 },
      { variantId: extraVariants[2].id, quantity: 4, price: 9.98, vatRate: 20 },
    ];
    const po = await approvedOrder(
      lines.map((l) => ({ variantId: l.variantId, orderedQuantity: l.quantity, unitCost: l.price, vatRate: l.vatRate }))
    );

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MATCH-ROUNDING-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: lines.map((l, i) => ({
        purchaseOrderItemId: po.items[i].id,
        variantId: l.variantId,
        invoicedQuantity: l.quantity,
        unitPrice: l.price,
        vatRate: l.vatRate,
      })),
    });
    expect(invoice.vatAmount.toFixed(2)).toBe('64.55');

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.MATCHED);
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('0.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('0.00');
  });

  it('6. Should report PRICE_MISMATCH when the invoice drops the discount agreed on the order', async () => {
    const po = await approvedOrder([{ variantId, orderedQuantity: 10, unitCost: 180.0, vatRate: 20, discountAmount: 100 }]);

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MISMATCH-DISCOUNT-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [{ purchaseOrderItemId: po.items[0].id, variantId, invoicedQuantity: 10, unitPrice: 180.0, vatRate: 20 }],
    });

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.PRICE_MISMATCH);
    // 2160.00 billed against (1800.00 - 100.00) * 1.20 = 2040.00.
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('0.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('120.00');
  });

  it('7. Should keep an invoice MATCHED when its only difference is a quantity within the quantity tolerance', async () => {
    const po = await approvedOrder([{ variantId, orderedQuantity: 10, unitCost: 180.0, vatRate: 20 }]);

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MATCH-QTY-TOLERANCE-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [{ purchaseOrderItemId: po.items[0].id, variantId, invoicedQuantity: 11, unitPrice: 180.0, vatRate: 20 }],
    });

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id, {
      ...DEFAULT_MATCHING_POLICY,
      quantityTolerance: 1,
    });
    expect(result.invoice.status).toBe(InvoiceStatus.MATCHED);
    // 2376.00 billed for 11 units against 2160.00 for the 10 ordered.
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('0.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('216.00');
  });

  it('8. Should report MULTIPLE_MISMATCH when the invoice both charges a different VAT rate and drops the agreed discount', async () => {
    const po = await approvedOrder([{ variantId, orderedQuantity: 10, unitCost: 180.0, vatRate: 20, discountAmount: 100 }]);

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MISMATCH-TAX-DISCOUNT-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [{ purchaseOrderItemId: po.items[0].id, variantId, invoicedQuantity: 10, unitPrice: 180.0, vatRate: 10 }],
    });

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.MULTIPLE_MISMATCH);
    // 180.00 VAT charged against 360.00 at 20% on the invoiced 1800.00 base; 1980.00 billed against 2040.00.
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('-180.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('-60.00');
  });

  it('9. Should keep an invoice MATCHED when it agrees with its order at unit prices finer than a cent', async () => {
    const { productId } = await superuserPrisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    const buttonVariant = await superuserPrisma.productVariant.create({
      data: {
        tenantId,
        productId,
        variantSku: `PNT-JEAN-DUGME-${Date.now()}`,
        size: 'STD',
        color: 'Bakır',
        costPrice: 2.13,
        salePrice: 5.0,
      },
    });
    // Unit price columns keep two decimals, so 2.125 and 33.335 are stored as 2.13 and 33.34, while the
    // line VAT and totals are computed from the prices as entered.
    const lines = [
      { variantId: buttonVariant.id, quantity: 100, price: 2.125 },
      { variantId, quantity: 1000, price: 33.335 },
    ];
    const po = await approvedOrder(
      lines.map((l) => ({ variantId: l.variantId, orderedQuantity: l.quantity, unitCost: l.price, vatRate: 20 }))
    );

    const invoice = await createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: 'FAT-MATCH-SUBCENT-' + Date.now(),
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: lines.map((l, i) => ({
        purchaseOrderItemId: po.items[i].id,
        variantId: l.variantId,
        invoicedQuantity: l.quantity,
        unitPrice: l.price,
        vatRate: 20,
      })),
    });
    const buttonLine = invoice.items.find((item) => item.variantId === buttonVariant.id)!;
    expect(buttonLine.unitPrice.toFixed(2)).toBe('2.13');
    expect(buttonLine.vatAmount.toFixed(2)).toBe('42.50');

    const result = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(result.invoice.status).toBe(InvoiceStatus.MATCHED);
    expect(result.snapshot.vatDifference.toFixed(2)).toBe('0.00');
    expect(result.snapshot.totalDifference.toFixed(2)).toBe('0.00');
  });

  // An invoice of 11 units against an order of 10 at 180.00 with 20% VAT: a quantity mismatch under the
  // default policy, MATCHED when the quantity tolerance is 1.
  async function elevenOfTenInvoice(number: string) {
    const po = await approvedOrder([{ variantId, orderedQuantity: 10, unitCost: 180.0, vatRate: 20 }]);
    return createInvoiceRecord(tenantId, userId, {
      supplierInvoiceNumber: `${number}-${Date.now()}`,
      supplierId,
      purchaseOrderId: po.id,
      invoiceDate: new Date(),
      items: [{ purchaseOrderItemId: po.items[0].id, variantId, invoicedQuantity: 11, unitPrice: 180.0, vatRate: 20 }],
    });
  }
  const quantityToleranceOne = { ...DEFAULT_MATCHING_POLICY, quantityTolerance: 1 };

  // Intent: a MATCHED result is final, so matching that invoice again neither moves it to a mismatch nor
  // overwrites the snapshot it was matched with.
  it('10. Should refuse to re-match a MATCHED invoice and keep its status and snapshot', async () => {
    const invoice = await elevenOfTenInvoice('FAT-REMATCH-MATCHED');
    const matched = await matchSupplierInvoice(tenantId, userId, invoice.id, quantityToleranceOne);
    expect(matched.invoice.status).toBe(InvoiceStatus.MATCHED);

    await expect(matchSupplierInvoice(tenantId, userId, invoice.id)).rejects.toMatchObject({ name: 'AppError', statusCode: 409 });

    const stored = await superuserPrisma.invoiceRecord.findUniqueOrThrow({ where: { id: invoice.id }, include: { snapshot: true } });
    expect(stored.status).toBe(InvoiceStatus.MATCHED);
    expect(stored.snapshot).toEqual(matched.snapshot);
  });

  // Intent: an invoice under a mismatch can come out MATCHED when it is matched again.
  it('11. Should let a re-match move an invoice from a mismatch to MATCHED', async () => {
    const invoice = await elevenOfTenInvoice('FAT-REMATCH-TO-MATCHED');
    const first = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(first.invoice.status).toBe(InvoiceStatus.QUANTITY_MISMATCH);

    const second = await matchSupplierInvoice(tenantId, userId, invoice.id, quantityToleranceOne);
    expect(second.invoice.status).toBe(InvoiceStatus.MATCHED);

    const stored = await superuserPrisma.matchResultSnapshot.findUniqueOrThrow({ where: { invoiceId: invoice.id } });
    expect(stored.status).toBe(InvoiceStatus.MATCHED);
    expect(stored.policySnapshot).toMatchObject({ quantityTolerance: 1 });
  });

  // Intent: the database itself keeps a MATCHED snapshot, even in a transaction that first moves its invoice
  // off MATCHED, which is the order in which matching writes the two rows.
  it('12. Should keep a MATCHED snapshot in the database after its invoice status is changed in the same transaction', async () => {
    const invoice = await elevenOfTenInvoice('FAT-SNAPSHOT-GUARD');
    const matched = await matchSupplierInvoice(tenantId, userId, invoice.id, quantityToleranceOne);
    expect(matched.snapshot.status).toBe(InvoiceStatus.MATCHED);

    await expect(
      superuserPrisma.$transaction(async (tx) => {
        await tx.invoiceRecord.update({ where: { id: invoice.id }, data: { status: InvoiceStatus.QUANTITY_MISMATCH } });
        await tx.matchResultSnapshot.update({ where: { invoiceId: invoice.id }, data: { status: InvoiceStatus.QUANTITY_MISMATCH } });
      })
    ).rejects.toThrow(/MATCHED durumundaki/);
    await expect(superuserPrisma.matchResultSnapshot.deleteMany({ where: { invoiceId: invoice.id } })).rejects.toThrow(/MATCHED durumundaki/);

    const stored = await superuserPrisma.invoiceRecord.findUniqueOrThrow({ where: { id: invoice.id }, include: { snapshot: true } });
    expect(stored.status).toBe(InvoiceStatus.MATCHED);
    expect(stored.snapshot).toEqual(matched.snapshot);
  });

  // Intent: only a MATCHED snapshot is protected; deleting any other snapshot removes it rather than being
  // skipped without an error.
  it('13. Should delete a snapshot that is not MATCHED', async () => {
    const invoice = await elevenOfTenInvoice('FAT-SNAPSHOT-DELETE');
    const first = await matchSupplierInvoice(tenantId, userId, invoice.id);
    expect(first.snapshot.status).toBe(InvoiceStatus.QUANTITY_MISMATCH);

    const { count } = await superuserPrisma.matchResultSnapshot.deleteMany({ where: { invoiceId: invoice.id } });
    expect(count).toBe(1);
  });
});

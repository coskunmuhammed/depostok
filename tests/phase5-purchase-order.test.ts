import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, PurchaseOrderStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  createPurchaseOrder,
  approvePurchaseOrder,
  cancelPurchaseOrder,
} from '../src/lib/services/purchase-order-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 5 Purchase Order Integration Test Suite', () => {
  let tenantId: string;
  let supplierId: string;
  let warehouseId: string;
  let userId: string;
  let variantId: string;

  beforeAll(async () => {
    // 1. Create clean tenant
    const tenant = await superuserPrisma.tenant.create({
      data: {
        name: 'Phase 5 PO Tenant Test',
        code: 'TENANT-PO-' + Date.now(),
      },
    });
    tenantId = tenant.id;

    // 2. Create supplier
    const supplier = await superuserPrisma.supplier.create({
      data: {
        tenantId,
        company: 'Tekstil Tedarik A.Ş.',
        contact: 'Ahmet Yılmaz',
        email: 'ahmet@tekstiltedarik.com',
      },
    });
    supplierId = supplier.id;

    // 3. Create company, branch, warehouse
    const company = await superuserPrisma.company.create({
      data: { tenantId, name: 'Test Firma A.Ş.' },
    });

    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Merkez Şube', code: 'SUBE-PO-' + Date.now() },
    });

    const warehouse = await superuserPrisma.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: 'WH-PO-' + Date.now() },
    });
    warehouseId = warehouse.id;

    // 4. Create user
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await superuserPrisma.user.create({
      data: {
        tenantId,
        name: 'Satın Alma Sorumlusu',
        email: 'satinalma@test.com',
        passwordHash,
      },
    });
    userId = user.id;

    // 5. Create product and variant
    const product = await superuserPrisma.product.create({
      data: {
        tenantId,
        name: 'Erkek Polo Yaka Tişört',
        mainSku: 'TSH-POLO-' + Date.now(),
        purchasePrice: 150.0,
        salePrice: 299.9,
      },
    });

    const variant = await superuserPrisma.productVariant.create({
      data: {
        tenantId,
        productId: product.id,
        variantSku: 'TSH-POLO-M-BLU-' + Date.now(),
        size: 'M',
        color: 'Mavi',
        costPrice: 150.0,
        salePrice: 299.9,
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

  it('1. Should create a PurchaseOrder with server-side calculated totals and DRAFT status', async () => {
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [
        {
          variantId,
          orderedQuantity: 20,
          unitCost: 100.0,
          discountAmount: 0.0,
          vatRate: 20.0,
        },
      ],
    });

    expect(po.orderNumber).toMatch(/^PO-\d{8}-\d{6}$/);
    expect(po.status).toBe(PurchaseOrderStatus.DRAFT);
    expect(po.items).toHaveLength(1);
    expect(po.items[0].orderedQuantity).toBe(20);
    expect(Number(po.subtotal)).toBe(2000.0); // 20 * 100
    expect(Number(po.vatAmount)).toBe(400.0); // 2000 * 20%
    expect(Number(po.totalAmount)).toBe(2400.0); // 2000 + 400
  });

  it('2. Should approve a DRAFT PurchaseOrder and transition to APPROVED status', async () => {
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [
        {
          variantId,
          orderedQuantity: 10,
          unitCost: 150.0,
        },
      ],
    });

    const approved = await approvePurchaseOrder(tenantId, userId, po.id);
    expect(approved.status).toBe(PurchaseOrderStatus.APPROVED);
    expect(approved.approvedById).toBe(userId);
    expect(approved.approvedAt).toBeDefined();
  });

  it('3. Should reject cancellation if items have been partially received', async () => {
    const po = await createPurchaseOrder(tenantId, userId, {
      supplierId,
      warehouseId,
      items: [
        {
          variantId,
          orderedQuantity: 10,
          unitCost: 150.0,
        },
      ],
    });

    // Manually set receivedQuantity > 0 for test check
    await superuserPrisma.purchaseOrderItem.update({
      where: { id: po.items[0].id },
      data: { receivedQuantity: 5 },
    });

    await expect(cancelPurchaseOrder(tenantId, userId, po.id, 'Test cancel')).rejects.toThrow(
      /Teslimat alınmış/
    );
  });
});

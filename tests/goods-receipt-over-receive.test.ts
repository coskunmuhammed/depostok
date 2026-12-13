// Intent: a caller who may not over-receive must be refused before a draft exists, because that draft could
// never be completed or removed and would keep the supplier's delivery note number.
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/v1/goods-receipts/route';
import { signJWTToken } from '../src/lib/auth';

const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });

describe('Goods receipt draft over-receive check', () => {
  let tenantId: string;
  let token: string;
  let order: { id: string; supplierId: string; warehouseId: string; itemId: string; variantId: string };

  beforeAll(async () => {
    const stamp = Date.now();
    const tenant = await db.tenant.create({ data: { name: 'Over Receive Tenant', code: `TENANT-OVR-${stamp}` } });
    tenantId = tenant.id;
    const company = await db.company.create({ data: { tenantId, name: 'Ege Mağazacılık A.Ş.' } });
    const branch = await db.branch.create({ data: { tenantId, companyId: company.id, name: 'Didim Şube', code: `SUBE-${stamp}` } });
    const warehouse = await db.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: `WH-${stamp}` } });
    const supplier = await db.supplier.create({ data: { tenantId, company: 'Dokuma Sanayi Ltd.' } });
    const product = await db.product.create({
      data: { tenantId, name: 'Keten Pantolon', mainSku: `PNT-${stamp}`, purchasePrice: 200, salePrice: 450 },
    });
    const variant = await db.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `PNT-${stamp}-38`, size: '38', color: 'Bej' },
    });
    const user = await db.user.create({
      data: { tenantId, name: 'Depo Görevlisi', email: `depo-${stamp}@example.com`, passwordHash: 'unused', mustChangePassword: false },
    });
    const receive = await db.permission.upsert({
      where: { code: 'STOCK_RECEIVE' },
      update: {},
      create: { code: 'STOCK_RECEIVE', name: 'STOCK RECEIVE', category: 'STOCK' },
    });
    await db.userPermission.create({ data: { userId: user.id, permissionId: receive.id, isGranted: true } });
    const created = await db.purchaseOrder.create({
      data: {
        tenantId,
        orderNumber: `PO-${stamp}`,
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        status: 'PARTIALLY_RECEIVED',
        createdById: user.id,
        subtotal: 2000,
        vatAmount: 400,
        totalAmount: 2400,
        items: { create: [{ tenantId, variantId: variant.id, orderedQuantity: 10, receivedQuantity: 4, unitCost: 200, vatAmount: 400, lineTotal: 2400 }] },
      },
      include: { items: true },
    });
    order = { id: created.id, supplierId: supplier.id, warehouseId: warehouse.id, itemId: created.items[0].id, variantId: variant.id };
    token = await signJWTToken({ userId: user.id, tenantId, email: user.email, name: user.name, roles: [], permissions: [] });
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  const receive = (accepted: number, damaged: number) =>
    POST(
      new NextRequest('http://localhost/api/v1/goods-receipts', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: order.supplierId,
          purchaseOrderId: order.id,
          warehouseId: order.warehouseId,
          deliveryNoteNumber: 'IRS-2026-5510',
          items: [
            {
              variantId: order.variantId,
              purchaseOrderItemId: order.itemId,
              deliveredQuantity: accepted + damaged,
              acceptedQuantity: accepted,
              damagedAcceptedQuantity: damaged,
              unitCostSnapshot: 200,
            },
          ],
        }),
      }),
      { params: Promise.resolve({}) }
    );

  it('creates no draft for more than the order remainder, and accepts the same note at the remainder', async () => {
    const refused = await receive(6, 1); // 7 against a remainder of 6
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toContain('PURCHASE_OVER_RECEIVE');
    expect(await db.goodsReceipt.count({ where: { tenantId } })).toBe(0);

    const accepted = await receive(5, 1);
    expect(accepted.status).toBe(201);
  });
});

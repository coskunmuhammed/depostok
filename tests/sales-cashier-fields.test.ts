// Intent: the sales list (GET /api/v1/sales) and the sale completion answer (POST /api/v1/sales/complete), its repeat
// with the same idempotency key included, name the cashier by id and name only. Cashiers may call both, so neither
// may carry anyone's e-mail address, which is also their sign-in name.
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { NextRequest } from 'next/server';
import { GET as listSales } from '../src/app/api/v1/sales/route';
import { POST as completeSale } from '../src/app/api/v1/sales/complete/route';
import { signJWTToken } from '../src/lib/auth';

const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });

type Person = { id: string; name: string; email: string };

describe('Cashier on the sales list and the completed sale', () => {
  let token: string;
  let cashier: Person;
  let otherCashier: Person;
  let manager: Person;
  let cart: Record<string, unknown>;

  beforeAll(async () => {
    const stamp = Date.now();
    const tenant = await db.tenant.create({ data: { name: 'Sales Cashier Tenant', code: `TENANT-SCF-${stamp}` } });
    const tenantId = tenant.id;
    const company = await db.company.create({ data: { tenantId, name: 'Ege Mağazacılık A.Ş.' } });
    const branch = await db.branch.create({ data: { tenantId, companyId: company.id, name: 'Didim Şube', code: `SUBE-${stamp}` } });
    const warehouse = await db.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Mağaza Deposu', code: `WH-${stamp}`, type: 'STORE' },
    });
    const shelf = await db.location.create({
      data: { tenantId, warehouseId: warehouse.id, zone: 'M', aisle: '01', rack: '01', shelf: '01', code: 'M-01-01-01', barcode: `LOC-${stamp}` },
    });
    const register = await db.cashRegister.create({
      data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: shelf.id, code: 'KASA-01', name: 'Kasa 1' },
    });
    const product = await db.product.create({
      data: { tenantId, name: 'Keten Gömlek', mainSku: `GOMLEK-${stamp}`, purchasePrice: 200, salePrice: 500, vatRate: 20 },
    });
    const variant = await db.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `GOMLEK-${stamp}-M-BEYAZ`, size: 'M', color: 'Beyaz', salePrice: 500, costPrice: 200 },
    });
    await db.stockBalance.create({ data: { tenantId, locationId: shelf.id, variantId: variant.id, quantity: 10 } });

    const permissions = await Promise.all(
      ['RETAIL_SALE_VIEW', 'RETAIL_SALE_CREATE'].map((code) =>
        db.permission.upsert({ where: { code }, update: {}, create: { code, name: code.replace(/_/g, ' '), category: 'RETAIL' } })
      )
    );
    const cashierRole = await db.role.create({
      data: { tenantId, name: 'CASHIER', rolePermissions: { create: permissions.map((p) => ({ permissionId: p.id })) } },
    });
    const person = (name: string, email: string, withRole: boolean) =>
      db.user.create({
        data: {
          tenantId,
          name,
          email,
          passwordHash: 'not-used-by-this-test',
          mustChangePassword: false,
          ...(withRole ? { userRoles: { create: { roleId: cashierRole.id } } } : {}),
        },
        select: { id: true, name: true, email: true },
      });
    manager = await person('Mehmet Yılmaz', `mehmet.yilmaz-${stamp}@example.com`, false);
    otherCashier = await person('Can Kaya', `can.kaya-${stamp}@example.com`, true);
    cashier = await person('Ayşe Demir', `ayse.demir-${stamp}@example.com`, true);

    const session = await db.registerSession.create({
      data: { tenantId, registerId: register.id, userId: manager.id, openingCash: 500 },
    });
    for (const [n, seller] of [manager, otherCashier].entries()) {
      await db.sale.create({
        data: {
          tenantId,
          saleNumber: `SAL-${stamp}-${n + 1}`,
          registerId: register.id,
          registerSessionId: session.id,
          branchId: branch.id,
          warehouseId: warehouse.id,
          userId: seller.id,
          subtotal: 500,
          vatAmount: 83.33,
          finalAmount: 500,
          completedAt: new Date(),
        },
      });
    }

    cart = {
      registerId: register.id,
      registerSessionId: session.id,
      items: [{ variantId: variant.id, quantity: 1 }],
      payments: [{ paymentType: 'CASH', amount: 500 }],
    };
    token = await signJWTToken({ userId: cashier.id, tenantId, email: cashier.email, name: cashier.name, roles: ['CASHIER'], permissions: [] });
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  const noParams = { params: Promise.resolve({}) };
  const everyEmail = () => [cashier.email, otherCashier.email, manager.email];
  const headers = () => ({ Authorization: `Bearer ${token}` });

  it('lists every sale with its cashier by id and name, and no one’s e-mail', async () => {
    const response = await listSales(new NextRequest('http://localhost/api/v1/sales?page=1&limit=20', { headers: headers() }), noParams);
    expect(response.status).toBe(200);
    const text = await response.text();

    const sellers = JSON.parse(text).items.map((sale: { user: unknown }) => sale.user);
    expect(sellers).toHaveLength(2);
    expect(sellers).toEqual(
      expect.arrayContaining([
        { id: manager.id, name: 'Mehmet Yılmaz' },
        { id: otherCashier.id, name: 'Can Kaya' },
      ])
    );
    for (const email of everyEmail()) expect(text).not.toContain(email);
  });

  it('answers a completed sale and its repeat with the cashier by id and name, and no e-mail', async () => {
    const key = `SCF-${Date.now()}`;
    const send = () =>
      completeSale(
        new NextRequest('http://localhost/api/v1/sales/complete', {
          method: 'POST',
          headers: { ...headers(), 'Content-Type': 'application/json', 'x-idempotency-key': key },
          body: JSON.stringify(cart),
        }),
        noParams
      );

    const texts: string[] = [];
    for (const response of [await send(), await send()]) {
      expect(response.status).toBe(200);
      texts.push(await response.text());
    }
    const [first, repeat] = texts.map((text) => JSON.parse(text).data);

    expect(first.user).toEqual({ id: cashier.id, name: 'Ayşe Demir' });
    expect(repeat.user).toEqual({ id: cashier.id, name: 'Ayşe Demir' });
    expect(repeat.id).toBe(first.id);
    for (const text of texts) {
      for (const email of everyEmail()) expect(text).not.toContain(email);
    }
  });
});

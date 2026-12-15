// Intent: a sale's detail names its cashier and the manager who opened the till by name only. Everyone who may
// view sales reads it, cashiers included, so it must not carry either person's password hash, PIN hash or e-mail.
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { GET } from '../src/app/api/v1/sales/[id]/route';
import { signJWTToken } from '../src/lib/auth';

const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });

describe('Sale detail people', () => {
  let saleId: string;
  let token: string;
  let manager: { id: string; email: string; passwordHash: string; pinHash: string | null };
  let cashier: { id: string; email: string; passwordHash: string };

  beforeAll(async () => {
    const stamp = Date.now();
    const tenant = await db.tenant.create({ data: { name: 'Sale Detail Tenant', code: `TENANT-SDU-${stamp}` } });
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

    manager = await db.user.create({
      data: {
        tenantId,
        name: 'Mehmet Yılmaz',
        email: `mehmet.yilmaz-${stamp}@example.com`,
        passwordHash: await bcrypt.hash('Kiyi-Mudur-2026', 10),
        pinHash: await bcrypt.hash('4826', 10),
        mustChangePassword: false,
      },
    });
    const view = await db.permission.upsert({
      where: { code: 'RETAIL_SALE_VIEW' },
      update: {},
      create: { code: 'RETAIL_SALE_VIEW', name: 'RETAIL SALE VIEW', category: 'RETAIL' },
    });
    const cashierRole = await db.role.create({
      data: { tenantId, name: 'CASHIER', rolePermissions: { create: { permissionId: view.id } } },
    });
    cashier = await db.user.create({
      data: {
        tenantId,
        name: 'Ayşe Demir',
        email: `ayse.demir-${stamp}@example.com`,
        passwordHash: await bcrypt.hash('Kiyi-Kasa-2026', 10),
        mustChangePassword: false,
        userRoles: { create: { roleId: cashierRole.id } },
      },
    });

    const session = await db.registerSession.create({
      data: { tenantId, registerId: register.id, userId: manager.id, openingCash: 500 },
    });
    const sale = await db.sale.create({
      data: {
        tenantId,
        saleNumber: `SAL-${stamp}`,
        registerId: register.id,
        registerSessionId: session.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        userId: cashier.id,
        subtotal: 500,
        vatAmount: 83.33,
        finalAmount: 500,
        completedAt: new Date(),
      },
    });
    saleId = sale.id;
    token = await signJWTToken({ userId: cashier.id, tenantId, email: cashier.email, name: 'Ayşe Demir', roles: ['CASHIER'], permissions: [] });
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  const readDetail = async () => {
    const response = await GET(
      new NextRequest(`http://localhost/api/v1/sales/${saleId}`, { headers: { Authorization: `Bearer ${token}` } }),
      { params: Promise.resolve({ id: saleId }) }
    );
    expect(response.status).toBe(200);
    return response.text();
  };

  it('names the cashier and the till opener by id and name only', async () => {
    const { data } = JSON.parse(await readDetail());

    expect(data.user).toEqual({ id: cashier.id, name: 'Ayşe Demir' });
    expect(data.registerSession.user).toEqual({ id: manager.id, name: 'Mehmet Yılmaz' });
  });

  it('carries no password hash, PIN hash or e-mail of either person anywhere in the response', async () => {
    const text = await readDetail();

    for (const secret of [manager.passwordHash, manager.pinHash!, cashier.passwordHash, manager.email, cashier.email]) {
      expect(text).not.toContain(secret);
    }
  });
});

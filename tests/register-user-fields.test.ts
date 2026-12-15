// Intent: the register, register session, cash movement and stock request answers a cashier can read name other
// people by id and name only. A user's e-mail is also their sign-in name, so none of these answers may carry it.
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { NextRequest } from 'next/server';
import { GET as listRegisters } from '../src/app/api/v1/registers/route';
import { GET as activeSession } from '../src/app/api/v1/registers/[id]/sessions/active/route';
import { POST as openSession } from '../src/app/api/v1/registers/[id]/open/route';
import { POST as closeSession } from '../src/app/api/v1/registers/[id]/close/route';
import { GET as listCashMovements } from '../src/app/api/v1/pos/cash-movements/route';
import { GET as listStockRequests } from '../src/app/api/v1/stock-requests/route';
import { GET as endOfDayReport } from '../src/app/api/v1/pos/reports/end-of-day/route';
import { signJWTToken } from '../src/lib/auth';
import { DEFAULT_ROLE_PERMISSIONS } from '../src/lib/permissions';

const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });

type Person = { id: string; name: string; email: string };

describe('Other people on the register, session, cash movement and stock request answers', () => {
  let token: string;
  let cashierRoleId: string;
  let cashier: Person;
  let manager: Person;
  let shownRegisterId: string;
  let emptyRegisterId: string;
  let closingRegisterId: string;
  let shownSessionId: string;
  let closingSessionId: string;

  beforeAll(async () => {
    const stamp = Date.now();
    const tenant = await db.tenant.create({ data: { name: 'Register People Tenant', code: `TENANT-RUF-${stamp}` } });
    const tenantId = tenant.id;
    const company = await db.company.create({ data: { tenantId, name: 'Ege Mağazacılık A.Ş.' } });
    const branch = await db.branch.create({ data: { tenantId, companyId: company.id, name: 'Didim Şube', code: `SUBE-${stamp}` } });
    const store = await db.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Mağaza Deposu', code: `WH-S-${stamp}`, type: 'STORE' },
    });
    const main = await db.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: `WH-M-${stamp}`, type: 'MAIN_WAREHOUSE' },
    });
    const shelf = await db.location.create({
      data: { tenantId, warehouseId: store.id, zone: 'M', aisle: '01', rack: '01', shelf: '01', code: 'M-01-01-01', barcode: `LOC-${stamp}` },
    });
    const register = (code: string, name: string) =>
      db.cashRegister.create({
        data: { tenantId, branchId: branch.id, warehouseId: store.id, defaultLocationId: shelf.id, code, name },
      });
    shownRegisterId = (await register('KASA-01', 'Kasa 1')).id;
    emptyRegisterId = (await register('KASA-02', 'Kasa 2')).id;
    closingRegisterId = (await register('KASA-03', 'Kasa 3')).id;
    const product = await db.product.create({
      data: { tenantId, name: 'Keten Gömlek', mainSku: `GOMLEK-${stamp}`, purchasePrice: 200, salePrice: 500, vatRate: 20 },
    });
    const variant = await db.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `GOMLEK-${stamp}-M-BEYAZ`, size: 'M', color: 'Beyaz', salePrice: 500, costPrice: 200 },
    });

    const permissions = await Promise.all(
      DEFAULT_ROLE_PERMISSIONS.CASHIER.map((code) =>
        db.permission.upsert({ where: { code }, update: {}, create: { code, name: code.replace(/_/g, ' '), category: 'RETAIL' } })
      )
    );
    const cashierRole = await db.role.create({
      data: { tenantId, name: 'CASHIER', rolePermissions: { create: permissions.map((p) => ({ permissionId: p.id })) } },
    });
    cashierRoleId = cashierRole.id;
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
    cashier = await person('Ayşe Demir', `ayse.demir-${stamp}@example.com`, true);

    shownSessionId = (await db.registerSession.create({ data: { tenantId, registerId: shownRegisterId, userId: manager.id, openingCash: 500 } })).id;
    closingSessionId = (await db.registerSession.create({ data: { tenantId, registerId: closingRegisterId, userId: manager.id, openingCash: 300 } })).id;
    await db.cashMovement.create({
      data: { tenantId, registerSessionId: shownSessionId, type: 'CASH_IN', amount: 150, reason: 'Bozuk para eklendi', createdById: manager.id },
    });
    await db.stockRequest.create({
      data: {
        tenantId,
        requestNumber: `TRN-${stamp}`,
        sourceBranchId: branch.id,
        requestedFromWarehouseId: main.id,
        destinationBranchId: branch.id,
        requestedById: manager.id,
        status: 'REQUESTED',
        items: { create: [{ variantId: variant.id, requestedQty: 5 }] },
      },
    });

    token = await signJWTToken({ userId: cashier.id, tenantId, email: cashier.email, name: cashier.name, roles: ['CASHIER'], permissions: [] });
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  const headers = () => ({ Authorization: `Bearer ${token}` });
  const get = (url: string) => new NextRequest(`http://localhost${url}`, { headers: headers() });
  const post = (url: string, body: unknown) =>
    new NextRequest(`http://localhost${url}`, {
      method: 'POST',
      headers: { ...headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const params = (id?: string) => ({ params: Promise.resolve(id ? { id } : {}) }) as { params: Promise<{ id: string }> };
  const read = async (response: Response) => {
    expect(response.status).toBe(200);
    const text = await response.text();
    for (const email of [cashier.email, manager.email]) expect(text).not.toContain(email);
    return JSON.parse(text).data;
  };
  const managerByName = () => ({ id: manager.id, name: 'Mehmet Yılmaz' });

  it('lists registers with whoever opened the open session by id and name', async () => {
    const registers = await read(await listRegisters(get('/api/v1/registers'), params()));
    const shown = registers.find((r: { id: string }) => r.id === shownRegisterId);
    expect(shown.sessions.map((s: { user: unknown }) => s.user)).toEqual([managerByName()]);
  });

  it('answers the open session of a register with whoever opened it by id and name', async () => {
    const session = await read(await activeSession(get(`/api/v1/registers/${shownRegisterId}/sessions/active`), params(shownRegisterId)));
    expect(session.id).toBe(shownSessionId);
    expect(session.user).toEqual(managerByName());
  });

  it('lists a session’s cash movements with whoever recorded them by id and name', async () => {
    const movements = await read(
      await listCashMovements(get(`/api/v1/pos/cash-movements?registerSessionId=${shownSessionId}`), params())
    );
    expect(movements.map((m: { createdBy: unknown }) => m.createdBy)).toEqual([managerByName()]);
  });

  it('lists stock requests with whoever asked for them by id and name', async () => {
    const requests = await read(await listStockRequests(get('/api/v1/stock-requests'), params()));
    expect(requests.map((r: { requestedBy: unknown }) => r.requestedBy)).toEqual([managerByName()]);
  });

  it('answers opening a session and closing someone else’s with each person by id and name', async () => {
    const opened = await read(await openSession(post(`/api/v1/registers/${emptyRegisterId}/open`, { openingCash: 200 }), params(emptyRegisterId)));
    expect(opened.user).toEqual({ id: cashier.id, name: 'Ayşe Demir' });

    const closed = await read(
      await closeSession(
        post(`/api/v1/registers/${closingRegisterId}/close`, { sessionId: closingSessionId, closingCash: 300 }),
        params(closingRegisterId)
      )
    );
    expect(closed.session.status).toBe('CLOSED');
    expect(closed.session.user).toEqual(managerByName());
  });

  it('names the session’s cashier on the end-of-day report by id and name once a store lets cashiers read it', async () => {
    const report = await db.permission.upsert({
      where: { code: 'RETAIL_CLOSE_REPORT_VIEW' },
      update: {},
      create: { code: 'RETAIL_CLOSE_REPORT_VIEW', name: 'RETAIL CLOSE REPORT VIEW', category: 'RETAIL' },
    });
    await db.rolePermission.create({ data: { roleId: cashierRoleId, permissionId: report.id } });

    const summary = await read(
      await endOfDayReport(get(`/api/v1/pos/reports/end-of-day?registerSessionId=${shownSessionId}`), params())
    );
    expect(summary.cashier).toEqual(managerByName());
  });
});

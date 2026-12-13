// Guards the stock endpoint, session key, manager approvals, discount limit and login page.
import './support/owner-connection';
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SignJWT } from 'jose';
import bcrypt from 'bcryptjs';
import { createRequire } from 'module';
import { prisma } from '@/lib/prisma';
import { signJWTToken, verifyJWTToken } from '@/lib/auth';
import { middleware } from '@/middleware';
import { DEFAULT_ROLE_PERMISSIONS, type PermissionCode } from '@/lib/permissions';
import { POST as postMovement } from '@/app/api/v1/stock/movements/route';
import { POST as postOverride } from '@/app/api/v1/pos/manager-override/route';
import { POST as postClose } from '@/app/api/v1/registers/[id]/close/route';
import { POST as postSale } from '@/app/api/v1/sales/complete/route';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));

const run = `${Date.now()}`;
const PASSWORD = { manager: 'Mudur-Sifresi-7!', cashier: 'Kasiyer-Sifresi-7!' };
const PIN = '482913';

let tenantId: string;
let variantId: string;
let shelfId: string;
let backShelfId: string;
let foreignShelfId: string;
let registerId: string;
let warehouseId: string;

type TestUser = { id: string; email: string; token: string };
let manager: TestUser;

async function createTenant(label: string) {
  const tenant = await prisma.tenant.create({ data: { name: `Kıyı ${label}`, code: `SEC-${label}-${run}` } });
  const company = await prisma.company.create({ data: { tenantId: tenant.id, name: `Kıyı ${label} A.Ş.` } });
  const branch = await prisma.branch.create({
    data: { tenantId: tenant.id, companyId: company.id, name: 'Merkez', code: 'MERKEZ' },
  });
  const warehouse = await prisma.warehouse.create({
    data: { tenantId: tenant.id, branchId: branch.id, name: 'Mağaza Deposu', code: 'MGZ', type: 'STORE' },
  });
  const shelf = async (code: string) =>
    prisma.location.create({
      data: {
        tenantId: tenant.id,
        warehouseId: warehouse.id,
        zone: code[0],
        aisle: '01',
        rack: '01',
        shelf: '01',
        code,
        barcode: `LOC-${label}-${code}-${run}`,
      },
    });
  return { tenant, branch, warehouse, shelf };
}

async function createUser(
  name: string,
  roleName: string,
  permissions: PermissionCode[],
  secrets: { password: string; pin?: string }
): Promise<TestUser> {
  const role = await prisma.role.upsert({
    where: { tenantId_name: { tenantId, name: roleName } },
    update: {},
    create: { tenantId, name: roleName },
  });
  const rows = await prisma.permission.findMany({ where: { code: { in: permissions } } });
  await prisma.rolePermission.createMany({
    data: rows.map((p) => ({ roleId: role.id, permissionId: p.id })),
    skipDuplicates: true,
  });
  const email = `${name}-${run}@kiyi.test`;
  const user = await prisma.user.create({
    data: {
      tenantId,
      name,
      email,
      passwordHash: await bcrypt.hash(secrets.password, 10),
      mustChangePassword: false,
      ...(secrets.pin ? { pinHash: await bcrypt.hash(secrets.pin, 10) } : {}),
      userRoles: { create: { roleId: role.id } },
    },
  });
  const token = await signJWTToken({
    userId: user.id,
    tenantId,
    email,
    name,
    roles: [roleName],
    permissions,
  });
  return { id: user.id, email, token };
}

// Each caller gets its own cashier so one test's failed attempts never rate-limit another.
let cashierCount = 0;
const createCashier = () =>
  createUser(
    `kasiyer${++cashierCount}`,
    'STORE_STAFF',
    DEFAULT_ROLE_PERMISSIONS.STORE_STAFF,
    { password: PASSWORD.cashier }
  );

async function call(
  handler: (req: NextRequest, ctx: any) => Promise<Response>,
  user: TestUser,
  body: unknown,
  id = 'x'
) {
  const request = new NextRequest('http://localhost/api', {
    method: 'POST',
    headers: { cookie: `didim_session=${user.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve({ id }) });
  return { status: response.status, body: await response.json() };
}

const stockAt = async (locationId: string) =>
  (await prisma.stockBalance.findUnique({ where: { locationId_variantId: { locationId, variantId } } }))
    ?.quantity ?? 0;

const openSession = async (userId: string) => {
  await prisma.registerSession.updateMany({ where: { registerId, status: 'OPEN' }, data: { status: 'CLOSED' } });
  return prisma.registerSession.create({
    data: { tenantId, registerId, userId, openingCash: 500, status: 'OPEN' },
  });
};

beforeAll(async () => {
  const own = await createTenant('A');
  tenantId = own.tenant.id;
  warehouseId = own.warehouse.id;
  shelfId = (await own.shelf('A-01')).id;
  backShelfId = (await own.shelf('B-01')).id;
  const other = await createTenant('B');
  foreignShelfId = (await other.shelf('A-01')).id;

  const product = await prisma.product.create({
    data: { tenantId, name: 'Pamuk Tişört', mainSku: `TS-${run}`, purchasePrice: 180, salePrice: 450, vatRate: 20 },
  });
  variantId = (
    await prisma.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `TS-${run}-M`, size: 'M', color: 'Siyah' },
    })
  ).id;
  await prisma.stockBalance.create({ data: { tenantId, locationId: shelfId, variantId, quantity: 40 } });
  registerId = (
    await prisma.cashRegister.create({
      data: {
        tenantId,
        branchId: own.branch.id,
        warehouseId,
        defaultLocationId: shelfId,
        code: 'KASA-1',
        name: 'Kasa 1',
      },
    })
  ).id;

  manager = await createUser('mudur', 'MANAGER', DEFAULT_ROLE_PERMISSIONS.MANAGER, {
    password: PASSWORD.manager,
    pin: PIN,
  });
});

describe('next is on a release without the known RCE and DoS advisories', () => {
  it('installs next 15.5.29 or later on the 15.x line', () => {
    const { version } = createRequire(__filename)('next/package.json');
    const [major, minor, patch] = version.split('.').map(Number);
    expect(major).toBeGreaterThanOrEqual(15);
    if (major === 15) expect(minor * 1000 + patch).toBeGreaterThanOrEqual(5029);
  });
});

describe('POST /api/v1/stock/movements', () => {
  const transfer = (items: object[], extra: object = {}) => ({
    type: 'INTER_LOCATION_TRANSFER',
    idempotencyKey: `sec-${Math.random()}`,
    items,
    ...extra,
  });

  it('never runs SQL smuggled in through a location id', async () => {
    await prisma.$executeRawUnsafe('DROP SEQUENCE IF EXISTS depo4_probe');
    await prisma.$executeRawUnsafe('CREATE SEQUENCE depo4_probe');
    const res = await call(
      postMovement,
      manager,
      transfer([
        { variantId, sourceLocationId: shelfId, targetLocationId: "x' OR nextval('depo4_probe') < 0 --", quantity: 1 },
      ])
    );
    const [probe] = await prisma.$queryRawUnsafe<Array<{ is_called: boolean }>>('SELECT is_called FROM depo4_probe');
    await prisma.$executeRawUnsafe('DROP SEQUENCE depo4_probe');

    expect(probe.is_called).toBe(false);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TARGET_LOCATION');
  });

  it("rejects another tenant's location before moving anything", async () => {
    const before = await stockAt(shelfId);
    const res = await call(
      postMovement,
      manager,
      transfer([{ variantId, sourceLocationId: shelfId, targetLocationId: foreignShelfId, quantity: 1 }])
    );
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TARGET_LOCATION');
    expect(await stockAt(shelfId)).toBe(before);
  });

  it('requires the stock permission that matches the movement', async () => {
    const counter = await createUser('sayimci', 'COUNT_STAFF', DEFAULT_ROLE_PERMISSIONS.COUNT_STAFF, {
      password: PASSWORD.cashier,
    });
    const before = await stockAt(shelfId);
    const res = await call(
      postMovement,
      counter,
      transfer([{ variantId, sourceLocationId: shelfId, targetLocationId: backShelfId, quantity: 1 }])
    );
    expect(res.status).toBe(403);
    expect(await stockAt(shelfId)).toBe(before);
  });

  it('does not let a transfer permission create or drop stock with a one-ended transfer', async () => {
    const staff = await createUser('reyoncu', 'STORE_STAFF', DEFAULT_ROLE_PERMISSIONS.STORE_STAFF, {
      password: PASSWORD.cashier,
    });
    const before = await stockAt(shelfId);
    for (const [type, item] of [
      ['DEPO_TO_MAGAZA', { variantId, targetLocationId: shelfId, quantity: 5 }],
      ['MAGAZA_TO_DEPO', { variantId, sourceLocationId: shelfId, quantity: 5 }],
    ] as const) {
      const res = await call(postMovement, staff, { type, idempotencyKey: `sec-${Math.random()}`, items: [item] });
      expect(res.status).toBe(400);
    }
    expect(await stockAt(shelfId)).toBe(before);
  });

  it('does not let a receive permission take stock out', async () => {
    const receiver = await createUser('kabulcu', 'RECEIVER', ['STOCK_RECEIVE'], { password: PASSWORD.cashier });
    const before = await stockAt(shelfId);
    const res = await call(postMovement, receiver, {
      type: 'MAL_KABUL',
      idempotencyKey: `sec-${Math.random()}`,
      items: [{ variantId, sourceLocationId: shelfId, targetLocationId: backShelfId, quantity: 1 }],
    });
    expect(res.status).toBe(400);
    expect(await stockAt(shelfId)).toBe(before);
  });

  it('answers a malformed request without database or library text', async () => {
    const res = await call(
      postMovement,
      manager,
      transfer([{ variantId, sourceLocationId: shelfId, targetLocationId: backShelfId, quantity: 1 }], {
        documentNo: 12345,
      })
    );
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/prisma|invocation|StockMovement|SELECT/i);
  });

  it('still moves stock for a valid transfer', async () => {
    const [from, to] = [await stockAt(shelfId), await stockAt(backShelfId)];
    const res = await call(
      postMovement,
      manager,
      transfer([{ variantId, sourceLocationId: shelfId, targetLocationId: backShelfId, quantity: 2 }])
    );
    expect(res.status).toBe(200);
    expect(await stockAt(shelfId)).toBe(from - 2);
    expect(await stockAt(backShelfId)).toBe(to + 2);
  });
});

describe('without JWT_SECRET', () => {
  // The signing key that used to be the fallback; it is public in the repository history.
  const oldKey = new TextEncoder().encode('didim-kiyi-export-secret-key-2026-production-secure');
  const forge = () =>
    new SignJWT({ userId: 'u', tenantId: 't', roles: ['ADMIN'], permissions: [] })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('1h')
      .sign(oldKey);

  async function withoutSecret<T>(work: () => Promise<T>) {
    const saved = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    vi.resetModules();
    try {
      return await work();
    } finally {
      process.env.JWT_SECRET = saved;
    }
  }

  it('the server refuses to start and names the variable', async () => {
    await withoutSecret(async () => {
      await expect(
        (async () => {
          const { register } = await import('@/instrumentation');
          await register();
        })()
      ).rejects.toThrow(/JWT_SECRET/);
    });
  });

  it('the .env.example placeholder is refused like a missing key', async () => {
    vi.stubEnv('JWT_SECRET', 'CHANGE_ME');
    vi.resetModules();
    const { register } = await import('@/instrumentation');
    expect(() => register()).toThrow(/JWT_SECRET/);
    const auth = await import('@/lib/auth');
    const forged = await new SignJWT({ userId: 'u', tenantId: 't', roles: ['ADMIN'], permissions: [] })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('CHANGE_ME'));
    expect(await auth.verifyJWTToken(forged)).toBeNull();
    vi.unstubAllEnvs();
  });

  it('exits the Node server instead of leaving it answering', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    await withoutSecret(async () => {
      const { register } = await import('@/instrumentation');
      expect(() => register()).toThrow(/JWT_SECRET/);
    });
    expect(exit).toHaveBeenCalledWith(1);
    exit.mockRestore();
    vi.unstubAllEnvs();
  });

  it('a token signed with the old built-in key is not accepted', async () => {
    const token = await forge();
    await withoutSecret(async () => {
      const auth = await import('@/lib/auth');
      expect(await auth.verifyJWTToken(token).catch(() => null)).toBeNull();
      const { middleware: guard } = await import('@/middleware');
      const request = new NextRequest('http://localhost/api/v1/sales', {
        headers: { cookie: `didim_session=${token}` },
      });
      await expect(guard(request)).rejects.toThrow(/JWT_SECRET/);
    });
  });

  it('with a secret set, the old key is rejected and a real session passes', async () => {
    expect(await verifyJWTToken(await forge())).toBeNull();
    const request = new NextRequest('http://localhost/api/v1/sales', {
      headers: { cookie: `didim_session=${manager.token}` },
    });
    expect((await middleware(request)).status).toBe(200);
  });
});

describe('cash difference approval at register close', () => {
  const close = (user: TestUser, sessionId: string, managerEmail: string, managerPassword: string) =>
    call(postClose, user, {
      sessionId,
      closingCash: 3000,
      managerEmail,
      managerPassword,
      managerReason: 'Sayım fazlası',
    });

  it('accepts no built-in password and no non-manager', async () => {
    const cashier = await createCashier();
    const session = await openSession(cashier.id);
    for (const [email, password] of [
      [manager.email, 'manager123'],
      [manager.email, 'admin123'],
      [cashier.email, PASSWORD.cashier],
      [cashier.email, 'manager123'],
    ]) {
      const res = await close(cashier, session.id, email, password);
      expect(res.status).toBe(400);
    }
    const after = await prisma.registerSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(after.status).toBe('OPEN');
  });

  it("closes with the manager's own password and records that manager", async () => {
    const cashier = await createCashier();
    const session = await openSession(cashier.id);
    const res = await close(cashier, session.id, manager.email, PASSWORD.manager);
    expect(res.status).toBe(200);
    const approval = await prisma.managerApproval.findFirstOrThrow({ where: { targetEntityId: session.id } });
    expect(approval.approverUserId).toBe(manager.id);
  });
});

describe('manager PIN', () => {
  const override = (user: TestUser, approverPin: string, discountPercent = 20) =>
    call(postOverride, user, {
      actionType: 'MAX_DISCOUNT_OVERRIDE',
      approverPin,
      reason: 'Sezon sonu',
      metadata: { discountPercent },
    });
  const approvalsBy = (userId: string) =>
    prisma.managerApproval.count({ where: { tenantId, requestedById: userId } });

  it('rejects a wrong PIN and records nothing', async () => {
    const cashier = await createCashier();
    const res = await override(cashier, '000000');
    expect(res.status).toBe(400);
    expect(await prisma.auditLog.count({ where: { tenantId, userId: cashier.id } })).toBe(0);
  });

  it('gives an active cashier no approval without a PIN', async () => {
    const cashier = await createCashier();
    const res = await override(cashier, '');
    expect(res.status).toBe(400);
    expect(await approvalsBy(cashier.id)).toBe(0);
  });

  it('records the owner of the PIN as approver', async () => {
    const cashier = await createCashier();
    const res = await override(cashier, PIN);
    expect(res.status).toBe(200);
    expect(res.body.data.approverUserId).toBe(manager.id);
    expect(await approvalsBy(cashier.id)).toBe(1);
  });

  it('stops PIN guessing after repeated misses', async () => {
    const cashier = await createCashier();
    for (let i = 0; i < 5; i++) await override(cashier, `11111${i}`);
    const res = await override(cashier, PIN);
    expect(res.status).toBe(400);
    expect(await approvalsBy(cashier.id)).toBe(0);
  });

  it('does not treat a deactivated cashier session as an administrator', async () => {
    const cashier = await createCashier();
    await prisma.user.update({ where: { id: cashier.id }, data: { status: 'INACTIVE' } });
    const res = await override(cashier, '');
    expect(res.status).toBe(401);
  });
});

describe('cashier discount limit', () => {
  // One 450 ₺ shirt with 90 ₺ off is a 20% discount, above the 10% cashier limit.
  const sale = (sessionId: string, extra: object) => ({
    registerId,
    registerSessionId: sessionId,
    idempotencyKey: `sale-${Math.random()}`,
    items: [{ variantId, quantity: 1, discountAmount: 90 }],
    payments: [{ paymentType: 'CASH', amount: 360 }],
    ...extra,
  });
  const approve = async (cashier: TestUser, discountPercent: number) =>
    (
      await call(postOverride, cashier, {
        actionType: 'MAX_DISCOUNT_OVERRIDE',
        approverPin: PIN,
        reason: 'Sezon sonu',
        metadata: { discountPercent },
      })
    ).body.data.id as string;

  it("ignores the client's own claim of approval", async () => {
    const cashier = await createCashier();
    const session = await openSession(cashier.id);
    const res = await call(postSale, cashier, sale(session.id, { hasManagerOverride: true }));
    expect(res.status).toBe(400);
    expect(await prisma.sale.count({ where: { userId: cashier.id } })).toBe(0);
  });

  it('accepts a server approval once', async () => {
    const cashier = await createCashier();
    const session = await openSession(cashier.id);
    const managerApprovalId = await approve(cashier, 20);
    const first = await call(postSale, cashier, sale(session.id, { managerApprovalId }));
    expect(first.status).toBe(200);
    const again = await call(postSale, cashier, sale(session.id, { managerApprovalId }));
    expect(again.status).toBe(400);
    expect(await prisma.sale.count({ where: { userId: cashier.id, status: 'COMPLETED' } })).toBe(1);
  });

  it('refuses an approval for a smaller discount, for another cashier, or gone stale', async () => {
    const cashier = await createCashier();
    const colleague = await createCashier();
    const session = await openSession(cashier.id);
    const tooSmall = await approve(cashier, 15);
    const notMine = await approve(colleague, 20);
    const stale = await approve(cashier, 20);
    await prisma.managerApproval.update({
      where: { id: stale },
      data: { createdAt: new Date(Date.now() - 16 * 60 * 1000) },
    });
    for (const managerApprovalId of [tooSmall, notMine, stale]) {
      const res = await call(postSale, cashier, sale(session.id, { managerApprovalId }));
      expect(res.status).toBe(400);
    }
    expect(await prisma.sale.count({ where: { userId: cashier.id } })).toBe(0);
  });
});

describe('login page', () => {
  it('starts empty and shows no password hint', async () => {
    const { default: LoginPage } = await import('@/app/login/page');
    const html = renderToStaticMarkup(React.createElement(LoginPage));
    const password = html.match(/<input[^>]*type="password"[^>]*>/)![0];
    expect(password).toContain('value=""');
    expect(html.match(/<input[^>]*type="email"[^>]*>/)![0]).toContain('value=""');
    expect(html).not.toContain('DidimAdminPassword2026!');
  });
});

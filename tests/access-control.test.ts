// Who may call what, and what they can see: real route handlers on the runtime database role
// (RUNTIME_DATABASE_URL), so row level security applies exactly as in the running application.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readdirSync } from 'fs';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { requireEnv } from './support/env';
import { prisma as runtime, runAsTenant } from '@/lib/prisma';
import { middleware } from '@/middleware';
import { DEFAULT_ROLE_PERMISSIONS, type PermissionCode } from '@/lib/permissions';
import { clearAllRateLimits } from '@/lib/rate-limit';
import { POST as login } from '@/app/api/auth/login/route';
import { GET as me } from '@/app/api/auth/me/route';
import { POST as changePassword } from '@/app/api/auth/change-password/route';
import * as dashboard from '@/app/api/v1/dashboard/summary/route';
import * as priceLists from '@/app/api/v1/price-lists/route';
import * as giftCards from '@/app/api/v1/gift-cards/route';
import * as loyalty from '@/app/api/v1/loyalty/route';
import * as customerGroups from '@/app/api/v1/customer-groups/route';
import * as search from '@/app/api/v1/search/route';
import * as registers from '@/app/api/v1/registers/route';
import * as registerOpen from '@/app/api/v1/registers/[id]/open/route';
import * as registerClose from '@/app/api/v1/registers/[id]/close/route';
import * as sales from '@/app/api/v1/sales/route';
import * as saleComplete from '@/app/api/v1/sales/complete/route';
import * as saleCancel from '@/app/api/v1/sales/[id]/cancel/route';
import * as saleReturn from '@/app/api/v1/sales/[id]/return/route';
import * as saleReceipt from '@/app/api/v1/sales/[id]/receipt/route';
import * as stockMovements from '@/app/api/v1/stock/movements/route';
import * as notificationRead from '@/app/api/v1/notifications/[id]/read/route';
import * as testLabSeed from '@/app/api/v1/pos-test-lab/seed/route';

// Fixtures and checks go through the table owner; the application code under test never does.
const owner = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const run = `${Date.now()}`;
const PASSWORD = 'Kiyi-Sifresi-7!';

type Handler = (request: NextRequest, context: any) => Promise<Response>;
type Store = Awaited<ReturnType<typeof createStore>>;
let own: Store;
let other: Store;

async function createStore(label: string) {
  const tenant = await owner.tenant.create({ data: { name: `Sahil ${label}`, code: `ACC-${label}-${run}` } });
  const tenantId = tenant.id;
  const company = await owner.company.create({ data: { tenantId, name: `Sahil ${label} A.Ş.` } });
  const branch = await owner.branch.create({
    data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' },
  });
  const warehouse = await owner.warehouse.create({
    data: { tenantId, branchId: branch.id, name: 'Mağaza Deposu', code: 'MGZ', type: 'STORE' },
  });
  const location = await owner.location.create({
    data: {
      tenantId, warehouseId: warehouse.id, zone: 'A', aisle: '01', rack: '01', shelf: '01',
      code: 'A-01', barcode: `ACC-LOC-${label}-${run}`,
    },
  });
  const product = await owner.product.create({
    data: { tenantId, name: `Keten Gömlek ${label}`, mainSku: `KG-${label}-${run}`, purchasePrice: 210, salePrice: 520, vatRate: 20 },
  });
  const variant = await owner.productVariant.create({
    data: { tenantId, productId: product.id, variantSku: `KG-${label}-${run}-M`, size: 'M', color: 'Beyaz' },
  });
  await owner.stockBalance.create({ data: { tenantId, locationId: location.id, variantId: variant.id, quantity: 25 } });
  const register = await owner.cashRegister.create({
    data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: location.id, code: 'KASA-1', name: `Kasa ${label}` },
  });
  const customer = await owner.customer.create({
    data: { tenantId, customerCode: `M-${label}-${run}`, firstName: 'Deniz', lastName: label, phone: `+90555${run.slice(-6)}${label === 'A' ? 1 : 2}` },
  });
  const giftCard = await owner.giftCard.create({
    data: { tenantId, code: `HC-${label}-${run}`, initialBalance: 500, currentBalance: 500 },
  });
  await owner.priceList.create({ data: { tenantId, name: `Liste ${label}`, code: `PL-${label}-${run}` } });
  return { tenantId, branch, warehouse, location, variant, register, customer, giftCard };
}

let userCount = 0;
async function createUser(
  store: Store,
  roleName: keyof typeof DEFAULT_ROLE_PERMISSIONS,
  options: { mustChangePassword?: boolean } = {}
) {
  const { tenantId } = store;
  const role = await owner.role.upsert({
    where: { tenantId_name: { tenantId, name: roleName } },
    update: {},
    create: { tenantId, name: roleName },
  });
  const codes: PermissionCode[] = DEFAULT_ROLE_PERMISSIONS[roleName];
  const rows = await owner.permission.findMany({ where: { code: { in: codes } } });
  await owner.rolePermission.createMany({
    data: rows.map((p) => ({ roleId: role.id, permissionId: p.id })),
    skipDuplicates: true,
  });
  const email = `acc${++userCount}-${run}@sahil.test`;
  const user = await owner.user.create({
    data: {
      tenantId,
      name: `${roleName} ${userCount}`,
      email,
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      mustChangePassword: options.mustChangePassword ?? false,
      userRoles: { create: { roleId: role.id } },
    },
  });
  const response = await call(login, { body: { email, password: PASSWORD } });
  expect(response.status).toBe(200);
  return { id: user.id, email, cookie: response.cookie! };
}

async function call(
  handler: Handler,
  options: { cookie?: string; method?: string; body?: unknown; query?: string; headers?: Record<string, string>; id?: string } = {}
) {
  const request = new NextRequest(`http://localhost/api${options.query ?? ''}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers: {
      'content-type': 'application/json',
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await handler(request, { params: Promise.resolve({ id: options.id ?? 'x' }) });
  const session = response.headers.get('set-cookie')?.match(/didim_session=[^;]+/)?.[0];
  const text = await response.text();
  return { status: response.status, body: JSON.parse(text), text, cookie: session };
}

const guard = (path: string, cookie?: string) =>
  middleware(new NextRequest(`http://localhost${path}`, { method: 'POST', headers: cookie ? { cookie } : {} }));

let manager: Awaited<ReturnType<typeof createUser>>;
let cashier: Awaited<ReturnType<typeof createUser>>;
let admin: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  own = await createStore('A');
  other = await createStore('B');
  manager = await createUser(own, 'MANAGER');
  cashier = await createUser(own, 'CASHIER');
  admin = await createUser(own, 'ADMIN');
});

afterAll(async () => {
  await owner.$disconnect();
});

describe('a request without a valid session is nobody, not an administrator', () => {
  const forged = () => ({ 'x-tenant-id': own.tenantId, 'x-user-id': 'x', 'x-user-roles': 'ADMIN' });

  it.each([
    ['the dashboard', dashboard.GET],
    ['price lists', priceLists.GET],
    ['gift cards', giftCards.GET],
    ['registers', registers.GET],
    ['search', search.GET],
  ])('refuses %s with 401, whatever identity headers it sends', async (_name, handler) => {
    expect((await call(handler, { headers: forged() })).status).toBe(401);
    expect((await call(handler, { cookie: 'didim_session=not-a-token', headers: forged() })).status).toBe(401);
  });

  it('ends a session as soon as the user is deactivated', async () => {
    const leaver = await createUser(own, 'MANAGER');
    expect((await call(dashboard.GET, { cookie: leaver.cookie })).status).toBe(200);
    await owner.user.update({ where: { id: leaver.id }, data: { status: 'INACTIVE' } });
    expect((await call(dashboard.GET, { cookie: leaver.cookie })).status).toBe(401);
    expect((await call(me, { cookie: leaver.cookie })).status).toBe(401);
  });
});

describe('a dot in the path does not skip the session check', () => {
  it.each([
    '/api/v1/sales/a.b/complete',
    '/api/v1/registers/a.b/close',
    '/api/v1/sales/x.json/cancel',
    '/api/v1/products/logo.png',
  ])('asks for a session on %s', async (path) => {
    expect((await guard(path)).status).toBe(401);
  });

  it('serves every file in public/ without one', async () => {
    for (const file of readdirSync('public')) {
      expect((await guard(`/${file}`)).status).toBe(200);
    }
  });
});

describe('permissions come from the database', () => {
  it('refuses a cashier who claims to be an administrator in a header', async () => {
    const res = await call(priceLists.POST, {
      cookie: cashier.cookie,
      headers: { 'x-user-roles': 'ADMIN' },
      body: { name: 'Sızma', code: `SZ-${run}` },
    });
    expect(res.status).toBe(403);
    expect(await owner.priceList.count({ where: { code: `SZ-${run}` } })).toBe(0);
  });

  it('honours a permission revoked from one user while the session is open', async () => {
    const user = await createUser(own, 'MANAGER');
    expect((await call(priceLists.GET, { cookie: user.cookie })).status).toBe(200);
    const permission = await owner.permission.findUniqueOrThrow({ where: { code: 'PRICE_LIST_VIEW' } });
    await owner.userPermission.create({ data: { userId: user.id, permissionId: permission.id, isGranted: false } });
    expect((await call(priceLists.GET, { cookie: user.cookie })).status).toBe(403);
  });

  it('lets a till look up one gift card but not list them all', async () => {
    const one = await call(giftCards.GET, { cookie: cashier.cookie, query: `?code=${own.giftCard.code}` });
    expect(one.status).toBe(200);
    expect(one.body.data.code).toBe(own.giftCard.code);
    expect((await call(giftCards.GET, { cookie: cashier.cookie })).status).toBe(403);
    expect((await call(giftCards.GET, { cookie: manager.cookie })).status).toBe(200);
  });
});

describe('the application sees one tenant at a time', () => {
  it('reads no tenant rows at all without a tenant', async () => {
    expect(await runtime.product.count()).toBe(0);
    expect(await runtime.user.count()).toBe(0);
    expect(await runtime.cashRegister.count()).toBe(0);
  });

  it('keeps concurrent work for two tenants apart', async () => {
    const skus = (tenantId: string) =>
      runAsTenant(tenantId, async () => (await runtime.product.findMany()).map((p) => p.tenantId));
    const [first, second] = await Promise.all([skus(own.tenantId), skus(other.tenantId)]);
    expect(first).toEqual([own.tenantId]);
    expect(second).toEqual([other.tenantId]);
  });

  it("does not find another tenant's gift card, customer, price list or register", async () => {
    const card = await call(giftCards.GET, { cookie: manager.cookie, query: `?code=${other.giftCard.code}` });
    expect(card.body.data).toBeNull();
    const points = await call(loyalty.GET, { cookie: manager.cookie, query: `?customerId=${other.customer.id}` });
    expect(points.status).toBe(404);
    const lists = await call(priceLists.GET, { cookie: manager.cookie });
    expect(lists.body.data.map((l: { name: string }) => l.name)).toEqual(['Liste A']);
    const tills = await call(registers.GET, { cookie: manager.cookie });
    expect(tills.body.data.map((r: { name: string }) => r.name)).toEqual(['Kasa A']);
  });

  it('runs a till day on the runtime role: open, sell, hold, cancel, return, receipt, close', async () => {
    const { register, variant, location } = own;
    const opened = await call(registerOpen.POST, { cookie: cashier.cookie, id: register.id, body: { openingCash: 500 } });
    expect(opened.status).toBe(200);
    const registerSessionId = opened.body.data.id;
    const line = { variantId: variant.id, quantity: 1 };

    const sold = await call(saleComplete.POST, {
      cookie: cashier.cookie,
      body: {
        registerId: register.id, registerSessionId, idempotencyKey: `acc-${run}`,
        items: [line], payments: [{ paymentType: 'CASH', amount: 520 }],
      },
    });
    expect(sold.status).toBe(200);

    const held = await call(sales.POST, { cookie: cashier.cookie, body: { registerId: register.id, registerSessionId, items: [line] } });
    expect(held.status).toBe(200);
    expect((await call(saleCancel.POST, { cookie: cashier.cookie, id: held.body.data.id, body: {} })).status).toBe(200);

    expect((await call(saleReceipt.GET, { cookie: cashier.cookie, id: sold.body.data.id })).status).toBe(200);

    const [soldLine] = await owner.saleItem.findMany({ where: { saleId: sold.body.data.id } });
    const returned = await call(saleReturn.POST, {
      cookie: manager.cookie,
      id: sold.body.data.id,
      body: {
        registerId: register.id, registerSessionId, reason: 'Beden uymadı', refundMethod: 'CASH',
        items: [{ saleItemId: soldLine.id, variantId: variant.id, quantity: 1, condition: 'SELLABLE' }],
      },
    });
    expect(returned.status).toBe(200);
    // A returned sale is history; cancelling is only for one that was never completed.
    expect((await call(saleCancel.POST, { cookie: cashier.cookie, id: sold.body.data.id, body: {} })).status).toBe(400);

    const closed = await call(registerClose.POST, {
      cookie: cashier.cookie,
      id: register.id,
      body: { sessionId: registerSessionId, closingCash: 500 },
    });
    expect(closed.status).toBe(200);
    const balance = await owner.stockBalance.findUniqueOrThrow({
      where: { locationId_variantId: { locationId: location.id, variantId: variant.id } },
    });
    expect(balance.quantity).toBe(25);
  });

  it('moves stock for its own tenant and none for another', async () => {
    const receive = (store: Store) =>
      call(stockMovements.POST, {
        cookie: manager.cookie,
        body: {
          type: 'MAL_KABUL',
          targetWarehouseId: store.warehouse.id,
          idempotencyKey: `acc-move-${store.tenantId}`,
          items: [{ variantId: store.variant.id, targetLocationId: store.location.id, quantity: 3 }],
        },
      });
    const quantity = async (store: Store) =>
      (await owner.stockBalance.findFirstOrThrow({ where: { tenantId: store.tenantId } })).quantity;

    expect((await receive(own)).status).toBe(200);
    expect(await quantity(own)).toBe(28);
    expect((await receive(other)).status).toBe(400);
    expect(await quantity(other)).toBe(25);
  });
});

// Defect fixed here: the read endpoint must change only a notification the caller's own list shows, theirs or everyone's.
describe('a notification is marked read only by someone it was sent to', () => {
  const cashDifference = (store: Store, userId: string) =>
    owner.notification.create({
      data: {
        tenantId: store.tenantId,
        userId,
        type: 'CASH_DIFFERENCE',
        severity: 'INFO',
        title: `Kasa Farkı Uyarısı (${store.register.name})`,
        message: `${store.register.name} kasa kapanışında -10.00 ₺ kasa farkı tespit edildi (Beklenen: 500.00 ₺, Sayılan: 490.00 ₺).`,
        entityType: 'RegisterSession',
      },
    });
  const lowStock = (store: Store) =>
    owner.notification.create({
      data: {
        tenantId: store.tenantId,
        type: 'CRITICAL_STOCK',
        severity: 'WARNING',
        title: 'DÜŞÜK STOK UYARISI',
        message: `Keten Gömlek (${store.variant.variantSku}): satılabilir stok 3 adede düştü.`,
        entityType: 'ProductVariant',
        entityId: store.variant.id,
      },
    });
  const markRead = (id: string) => call(notificationRead.POST, { cookie: manager.cookie, method: 'POST', id });
  const saved = (id: string) => owner.notification.findUniqueOrThrow({ where: { id } });

  it.each([
    ["another user's personal notification", () => cashDifference(own, cashier.id)],
    ["another tenant's notification", () => lowStock(other)],
  ])('leaves %s unread and answers that it was not found', async (_name, make) => {
    const notification = await make();
    const res = await markRead(notification.id);
    expect([res.status, res.body.error]).toEqual([404, 'Bildirim bulunamadı.']);
    const after = await saved(notification.id);
    expect([after.isRead, after.readAt]).toEqual([false, null]);
  });

  it.each([
    ['its own personal notification', () => cashDifference(own, manager.id)],
    ['a notification sent to everyone', () => lowStock(own)],
  ])('marks %s read', async (_name, make) => {
    const notification = await make();
    expect((await markRead(notification.id)).status).toBe(200);
    const after = await saved(notification.id);
    expect(after.isRead).toBe(true);
    expect(after.readAt).toBeInstanceOf(Date);
  });
});

describe('the seeded password has to be replaced at first sign-in', () => {
  it('lets the session do nothing else until the password changes', async () => {
    const fresh = await createUser(own, 'MANAGER', { mustChangePassword: true });

    const blocked = await call(dashboard.GET, { cookie: fresh.cookie });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await guard('/api/v1/dashboard/summary', fresh.cookie)).status).toBe(403);
    expect((await guard('/products', fresh.cookie)).headers.get('location')).toBe('http://localhost/change-password');
    expect((await guard('/api/auth/change-password', fresh.cookie)).status).toBe(200);

    const changed = await call(changePassword, {
      cookie: fresh.cookie,
      body: { currentPassword: PASSWORD, newPassword: 'Yeni-Sahil-Sifresi-9!' },
    });
    expect(changed.status).toBe(200);
    expect((await call(dashboard.GET, { cookie: changed.cookie! })).status).toBe(200);
    expect((await guard('/api/v1/dashboard/summary', changed.cookie!)).status).toBe(200);
  });
});

describe('the sign-in limit cannot be reset from the request', () => {
  const attempt = (email: string, forwardedFor: string, password = 'yanlis-sifre') =>
    call(login, { body: { email, password }, headers: { 'x-forwarded-for': forwardedFor } });

  it('counts five misses per account however X-Forwarded-For changes', async () => {
    clearAllRateLimits();
    const target = await createUser(own, 'CASHIER');
    for (let i = 1; i <= 5; i++) expect((await attempt(target.email, `203.0.113.${i}`)).status).toBe(401);
    expect((await attempt(target.email, '203.0.113.99', PASSWORD)).status).toBe(429);
  });

  it('behind a trusted proxy, believes only the address that proxy appended', async () => {
    clearAllRateLimits();
    vi.stubEnv('TRUSTED_PROXY_HOPS', '1');
    const target = await createUser(own, 'CASHIER');
    for (let i = 1; i <= 5; i++) await attempt(target.email, `10.0.0.${i}, 198.51.100.7`);
    expect((await attempt(target.email, '10.0.0.99, 198.51.100.7')).status).toBe(429);
    expect((await attempt(target.email, '198.51.100.8', PASSWORD)).status).toBe(200);
    vi.unstubAllEnvs();
  });
});

describe('POS test data on a live store', () => {
  it('cannot be loaded or reset in production, even by an administrator', async () => {
    const before = await owner.product.count({ where: { tenantId: own.tenantId } });
    vi.stubEnv('NODE_ENV', 'production');
    const seeded = await call(testLabSeed.POST, { cookie: admin.cookie, body: {} });
    const reset = await call(testLabSeed.DELETE, { cookie: admin.cookie, method: 'DELETE' });
    vi.unstubAllEnvs();
    expect([seeded.status, reset.status]).toEqual([403, 403]);
    expect(await owner.product.count({ where: { tenantId: own.tenantId } })).toBe(before);
  });

  it('needs the test lab permission outside production', async () => {
    expect((await call(testLabSeed.POST, { cookie: manager.cookie, body: {} })).status).toBe(403);
  });
});

describe('an internal failure', () => {
  it('answers with a general message and leaves the detail in the server log', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call(customerGroups.POST, { cookie: manager.cookie, body: { code: `G-${run}` } });
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('İşlem tamamlanamadı. Lütfen tekrar deneyin.');
    expect(res.text).not.toMatch(/prisma|invocation|customerGroup|Argument/i);
    expect(String(logged.mock.calls.flat())).toMatch(/Argument `name` is missing/);
    logged.mockRestore();
  });

  it('names a duplicate without the database message', async () => {
    const body = { name: 'Sadık Müşteri', code: `VIP-${run}` };
    expect((await call(customerGroups.POST, { cookie: manager.cookie, body })).status).toBe(200);
    const again = await call(customerGroups.POST, { cookie: manager.cookie, body });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('Bu kayıt zaten mevcut.');
  });
});

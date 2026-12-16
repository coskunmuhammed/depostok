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
import * as reverseMovement from '@/app/api/v1/stock/movements/[id]/reverse/route';
import * as notificationRead from '@/app/api/v1/notifications/[id]/read/route';
import * as testLabSeed from '@/app/api/v1/pos-test-lab/seed/route';
import * as mobileDrafts from '@/app/api/v1/mobile/drafts/route';
import * as replenishment from '@/app/api/v1/replenishment/route';
import * as stockRequests from '@/app/api/v1/stock-requests/route';
import * as purchaseOrders from '@/app/api/v1/purchase-orders/route';
import * as goodsReceipts from '@/app/api/v1/goods-receipts/route';
import * as supplierReturns from '@/app/api/v1/supplier-returns/route';
import * as invoices from '@/app/api/v1/invoices/route';
import * as products from '@/app/api/product/route';
import * as categories from '@/app/api/category/route';
import * as auditLogs from '@/app/api/audit-logs/route';
import * as role from '@/app/api/v1/roles/[id]/route';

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
  options: { mustChangePassword?: boolean; permissions?: PermissionCode[] } = {}
) {
  const { tenantId } = store;
  const role = await owner.role.upsert({
    where: { tenantId_name: { tenantId, name: roleName } },
    update: {},
    create: { tenantId, name: roleName },
  });
  const codes: PermissionCode[] = options.permissions ?? DEFAULT_ROLE_PERMISSIONS[roleName];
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

// Intent (the defect): the audit log list is opened by «Denetim kayıtlarını görme» (AUDIT_LOG_VIEW) as the
// Rol yetkileri screen sets it, so taking that permission away closes the list.
describe('the audit log list follows «Denetim kayıtlarını görme»', () => {
  const ownLogin = (body: any, userId: string) =>
    body.data.some((log: any) => log.action === 'LOGIN_SUCCESS' && log.entityId === userId);

  it('closes for a role that keeps «Raporları görme» once the screen takes it away, and opens again', async () => {
    const roleName = `MUDUR_${run}`;
    const user = await createUser(own, roleName, { permissions: DEFAULT_ROLE_PERMISSIONS.MANAGER });
    const { id } = await owner.role.findUniqueOrThrow({ where: { tenantId_name: { tenantId: own.tenantId, name: roleName } } });
    const without = DEFAULT_ROLE_PERMISSIONS.MANAGER.filter((code) => code !== 'AUDIT_LOG_VIEW');

    const before = await call(auditLogs.GET, { cookie: user.cookie });
    expect(before.status).toBe(200);
    expect(ownLogin(before.body, user.id)).toBe(true);

    expect((await call(role.PUT, { cookie: admin.cookie, method: 'PUT', id, body: { permissions: without } })).status).toBe(200);
    const held = await owner.rolePermission.findMany({ where: { roleId: id }, include: { permission: true } });
    expect(held.map((rp) => rp.permission.code)).toContain('REPORT_VIEW');
    expect((await call(auditLogs.GET, { cookie: user.cookie })).status).toBe(403);

    const restored = [...without, 'AUDIT_LOG_VIEW'];
    expect((await call(role.PUT, { cookie: admin.cookie, method: 'PUT', id, body: { permissions: restored } })).status).toBe(200);
    expect((await call(auditLogs.GET, { cookie: user.cookie })).status).toBe(200);
  });

  it('opens for a role that holds it without «Raporları görme»', async () => {
    const user = await createUser(own, `DENETCI_${run}`, { permissions: ['AUDIT_LOG_VIEW'] });
    const res = await call(auditLogs.GET, { cookie: user.cookie });
    expect(res.status).toBe(200);
    expect(ownLogin(res.body, user.id)).toBe(true);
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

// Intent: the read endpoint changes only a notification the caller's own list shows, theirs or everyone's.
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

// PostgreSQL checks a foreign key past row level security, so without a lookup a write would accept
// an id another tenant owns. Each id below comes from the request body.
describe("a write takes only its own tenant's ids", () => {
  type Refs = {
    customer: string; branch: string; warehouse: string; location: string; variant: string; product: string;
    supplier: string; category: string; customerGroup: string; priceList: string; register: string;
    registerSession: string; purchaseOrder: string; purchaseOrderItem: string; goodsReceipt: string;
    goodsReceiptItem: string; draft: string; stockRequest: string; stockRequestItem: string;
  };
  let mine: Refs;
  let theirs: Refs;
  let numbered = 0;
  const unique = () => `${run}-${++numbered}`;

  async function createReferences(store: Store, userId: string): Promise<Refs> {
    const { tenantId, branch, warehouse, location, variant, register, customer } = store;
    const supplier = await owner.supplier.create({ data: { tenantId, company: `Ege Tekstil ${unique()}` } });
    const category = await owner.category.create({ data: { tenantId, name: 'Gömlek', code: `GOM-${unique()}` } });
    const customerGroup = await owner.customerGroup.create({ data: { tenantId, name: 'Sadık', code: `SDK-${unique()}` } });
    const priceList = await owner.priceList.findFirstOrThrow({ where: { tenantId } });
    const order = await owner.purchaseOrder.create({
      data: {
        tenantId, orderNumber: `PO-${unique()}`, supplierId: supplier.id, warehouseId: warehouse.id,
        subtotal: 50, vatAmount: 10, totalAmount: 60,
        items: {
          create: {
            tenantId, productId: variant.productId, variantId: variant.id, orderedQuantity: 5,
            unitCost: 10, vatAmount: 10, lineTotal: 60,
          },
        },
      },
      include: { items: true },
    });
    const receipt = await owner.goodsReceipt.create({
      data: {
        tenantId, receiptNumber: `GRN-${unique()}`, supplierId: supplier.id, purchaseOrderId: order.id,
        warehouseId: warehouse.id, deliveryNoteNumber: `IRS-${unique()}`, receivedById: userId,
        items: {
          create: {
            tenantId, variantId: variant.id, purchaseOrderItemId: order.items[0].id, targetLocationId: location.id,
            deliveredQuantity: 1, acceptedQuantity: 1, unitCostSnapshot: 10,
          },
        },
      },
      include: { items: true },
    });
    const session = await owner.registerSession.create({
      data: { tenantId, registerId: register.id, userId, openingCash: 0 },
    });
    // Receipt drafts: a count draft opens only on a count session's shelf and refuses a barcode no product has.
    const draft = await owner.operationDraft.create({
      data: { tenantId, userId, type: 'RECEIPT', draftNumber: `DRF-${unique()}` },
    });
    const request = await owner.stockRequest.create({
      data: {
        tenantId, requestNumber: `TRN-${unique()}`, sourceBranchId: branch.id, requestedFromWarehouseId: warehouse.id,
        destinationBranchId: branch.id, requestedById: userId, status: 'REQUESTED',
        items: { create: { variantId: variant.id, requestedQty: 2 } },
      },
      include: { items: true },
    });
    return {
      customer: customer.id, branch: branch.id, warehouse: warehouse.id, location: location.id,
      variant: variant.id, product: variant.productId, supplier: supplier.id, category: category.id,
      customerGroup: customerGroup.id, priceList: priceList.id, register: register.id, registerSession: session.id,
      purchaseOrder: order.id, purchaseOrderItem: order.items[0].id, goodsReceipt: receipt.id,
      goodsReceiptItem: receipt.items[0].id, draft: draft.id, stockRequest: request.id,
      stockRequestItem: request.items[0].id,
    };
  }

  beforeAll(async () => {
    const theirAdmin = await createUser(other, 'ADMIN');
    mine = await createReferences(own, admin.id);
    theirs = await createReferences(other, theirAdmin.id);
  });

  type Write = {
    handler: Handler;
    method?: string;
    succeeds: number;
    body: (r: Refs) => unknown;
    refuses: Array<[keyof Refs, string]>;
    rows: (tenantId: string) => Promise<number>;
  };

  const writes: Record<string, Write> = {
    'issue a gift card': {
      handler: giftCards.POST, succeeds: 200,
      body: (r) => ({ amount: 50, customerId: r.customer }),
      refuses: [['customer', 'Müşteri bulunamadı.']],
      rows: (tenantId) => owner.giftCard.count({ where: { tenantId } }),
    },
    'hold a sale': {
      handler: sales.POST, succeeds: 200,
      body: (r) => ({
        registerId: r.register, registerSessionId: r.registerSession,
        items: [{ variantId: r.variant, quantity: 1, sourceLocationId: r.location }],
      }),
      refuses: [['registerSession', 'Kasa oturumu bulunamadı.'], ['location', 'Raf bulunamadı.']],
      rows: (tenantId) => owner.sale.count({ where: { tenantId } }),
    },
    'create a price list': {
      handler: priceLists.POST, succeeds: 200,
      body: (r) => ({
        name: 'Yaz', code: `YAZ-${unique()}`, branchId: r.branch, customerGroupId: r.customerGroup,
        items: [{ variantId: r.variant, price: 99 }],
      }),
      refuses: [
        ['branch', 'Şube bulunamadı.'], ['customerGroup', 'Müşteri grubu bulunamadı.'], ['variant', 'Varyant bulunamadı.'],
      ],
      rows: (tenantId) => owner.priceList.count({ where: { tenantId } }),
    },
    'create a customer group': {
      handler: customerGroups.POST, succeeds: 200,
      body: (r) => ({ name: 'Toptan', code: `TOP-${unique()}`, priceListId: r.priceList }),
      refuses: [['priceList', 'Fiyat listesi bulunamadı.']],
      rows: (tenantId) => owner.customerGroup.count({ where: { tenantId } }),
    },
    'receive stock': {
      handler: stockMovements.POST, succeeds: 200,
      body: (r) => ({
        type: 'MAL_KABUL', targetWarehouseId: r.warehouse, idempotencyKey: `ref-${unique()}`,
        items: [{ variantId: r.variant, targetLocationId: r.location, quantity: 1 }],
      }),
      refuses: [['warehouse', 'Depo bulunamadı.']],
      rows: (tenantId) => owner.stockMovement.count({ where: { tenantId } }),
    },
    'start a mobile draft': {
      handler: mobileDrafts.POST, succeeds: 200,
      body: (r) => ({ action: 'CREATE_DRAFT', type: 'RECEIPT', branchId: r.branch, warehouseId: r.warehouse }),
      refuses: [['branch', 'Şube bulunamadı.'], ['warehouse', 'Depo bulunamadı.']],
      rows: (tenantId) => owner.operationDraft.count({ where: { tenantId } }),
    },
    'scan into a mobile draft': {
      handler: mobileDrafts.POST, succeeds: 200,
      body: (r) => ({ action: 'ADD_SCAN', draftId: r.draft, barcode: '8690000000001', locationId: r.location }),
      refuses: [['location', 'Raf bulunamadı.']],
      rows: (tenantId) => owner.draftScanEvent.count({ where: { tenantId } }),
    },
    'draft a replenishment transfer': {
      handler: replenishment.POST, succeeds: 200,
      body: (r) => ({
        sourceWarehouseId: r.warehouse, targetWarehouseId: r.warehouse, items: [{ variantId: r.variant, quantity: 1 }],
      }),
      refuses: [['warehouse', 'Depo bulunamadı.'], ['variant', 'Varyant bulunamadı.']],
      rows: (tenantId) => owner.stockMovement.count({ where: { tenantId } }),
    },
    'request stock from another branch': {
      handler: stockRequests.POST, succeeds: 200,
      body: (r) => ({
        sourceBranchId: r.branch, requestedFromWarehouseId: r.warehouse, destinationBranchId: r.branch,
        items: [{ variantId: r.variant, requestedQty: 1 }],
      }),
      refuses: [['branch', 'Şube bulunamadı.'], ['warehouse', 'Depo bulunamadı.'], ['variant', 'Varyant bulunamadı.']],
      rows: (tenantId) => owner.stockRequest.count({ where: { tenantId } }),
    },
    'order from a supplier': {
      handler: purchaseOrders.POST, succeeds: 201,
      body: (r) => ({
        supplierId: r.supplier, warehouseId: r.warehouse,
        items: [{ productId: r.product, variantId: r.variant, orderedQuantity: 1, unitCost: 10 }],
      }),
      refuses: [['variant', 'Varyant bulunamadı.'], ['product', 'Ürün bulunamadı.']],
      rows: (tenantId) => owner.purchaseOrder.count({ where: { tenantId } }),
    },
    'receive a delivery': {
      handler: goodsReceipts.POST, succeeds: 201,
      body: (r) => ({
        supplierId: r.supplier, purchaseOrderId: r.purchaseOrder, warehouseId: r.warehouse,
        deliveryNoteNumber: `IRS-${unique()}`,
        items: [{
          variantId: r.variant, purchaseOrderItemId: r.purchaseOrderItem, targetLocationId: r.location,
          deliveredQuantity: 1, acceptedQuantity: 1, unitCostSnapshot: 10,
        }],
      }),
      refuses: [
        ['supplier', 'Tedarikçi bulunamadı.'], ['warehouse', 'Depo bulunamadı.'], ['variant', 'Varyant bulunamadı.'],
        ['location', 'Raf bulunamadı.'], ['purchaseOrderItem', 'Sipariş kalemi bulunamadı.'],
      ],
      rows: (tenantId) => owner.goodsReceipt.count({ where: { tenantId } }),
    },
    'return goods to a supplier': {
      handler: supplierReturns.POST, succeeds: 201,
      body: (r) => ({
        supplierId: r.supplier, goodsReceiptId: r.goodsReceipt, purchaseOrderId: r.purchaseOrder,
        warehouseId: r.warehouse, reason: 'Dikiş hatası',
        items: [{ variantId: r.variant, sourceLocationId: r.location, quantity: 1, unitCostSnapshot: 10 }],
      }),
      refuses: [
        ['goodsReceipt', 'Mal kabul kaydı bulunamadı.'], ['purchaseOrder', 'Satın alma siparişi bulunamadı.'],
        ['warehouse', 'Depo bulunamadı.'], ['variant', 'Varyant bulunamadı.'], ['location', 'Raf bulunamadı.'],
      ],
      rows: (tenantId) => owner.supplierReturn.count({ where: { tenantId } }),
    },
    'enter a supplier invoice': {
      handler: invoices.POST, succeeds: 201,
      body: (r) => ({
        supplierInvoiceNumber: `FT-${unique()}`, supplierId: r.supplier, purchaseOrderId: r.purchaseOrder,
        goodsReceiptId: r.goodsReceipt, invoiceDate: '2026-12-01',
        items: [{
          purchaseOrderItemId: r.purchaseOrderItem, goodsReceiptItemId: r.goodsReceiptItem, variantId: r.variant,
          invoicedQuantity: 1, unitPrice: 10,
        }],
      }),
      refuses: [
        ['supplier', 'Tedarikçi bulunamadı.'], ['purchaseOrder', 'Satın alma siparişi bulunamadı.'],
        ['goodsReceipt', 'Mal kabul kaydı bulunamadı.'], ['variant', 'Varyant bulunamadı.'],
        ['purchaseOrderItem', 'Fatura kalemi bu faturanın siparişine ya da mal kabulüne ait değil.'],
        ['goodsReceiptItem', 'Fatura kalemi bu faturanın siparişine ya da mal kabulüne ait değil.'],
      ],
      rows: (tenantId) => owner.invoiceRecord.count({ where: { tenantId } }),
    },
    'create a product': {
      handler: products.POST, succeeds: 200,
      body: (r) => ({
        name: 'Keten Pantolon', mainSku: `KP-${unique()}`, supplierId: r.supplier,
        purchasePrice: 300, salePrice: 650, vatRate: 20,
      }),
      refuses: [['supplier', 'Tedarikçi bulunamadı.']],
      rows: (tenantId) => owner.product.count({ where: { tenantId } }),
    },
    'create a subcategory': {
      handler: categories.POST, succeeds: 200,
      body: (r) => ({ name: 'Kısa Kollu', code: `KK-${unique()}`, parentId: r.category }),
      refuses: [['category', 'Kategori bulunamadı.']],
      rows: (tenantId) => owner.category.count({ where: { tenantId } }),
    },
  };

  const refusals = Object.entries(writes).flatMap(([name, write]) =>
    write.refuses.map(([ref, message]) => [name, ref, message] as const)
  );

  it.each(refusals)("%s: refuses another tenant's %s and writes nothing", async (name, ref, message) => {
    const write = writes[name];
    const before = await write.rows(own.tenantId);
    const res = await call(write.handler, { cookie: admin.cookie, body: write.body({ ...mine, [ref]: theirs[ref] }) });
    expect([res.status, res.body.error]).toEqual([404, message]);
    expect(await write.rows(own.tenantId)).toBe(before);
  });

  it.each(Object.keys(writes))("%s: still works with the tenant's own ids", async (name) => {
    const write = writes[name];
    const before = await write.rows(own.tenantId);
    const res = await call(write.handler, { cookie: admin.cookie, body: write.body(mine) });
    expect(res.status).toBe(write.succeeds);
    expect(await write.rows(own.tenantId)).toBe(before + 1);
  });

  it("approves only the request's own items, and changes no other request's", async () => {
    const approve = (itemId: string) =>
      call(stockRequests.PATCH, {
        cookie: admin.cookie, method: 'PATCH',
        body: { requestId: mine.stockRequest, approvedItems: [{ itemId, approvedQty: 0 }] },
      });
    const mySecond = await owner.stockRequest.create({
      data: {
        tenantId: own.tenantId, requestNumber: `TRN-${unique()}`, sourceBranchId: mine.branch,
        requestedFromWarehouseId: mine.warehouse, destinationBranchId: mine.branch, requestedById: admin.id,
        status: 'REQUESTED', items: { create: { variantId: mine.variant, requestedQty: 4 } },
      },
      include: { items: true },
    });

    for (const stranger of [theirs.stockRequestItem, mySecond.items[0].id]) {
      const res = await approve(stranger);
      expect([res.status, res.body.error]).toEqual([404, 'Talep kalemi bulunamadı.']);
      expect((await owner.stockRequestItem.findUniqueOrThrow({ where: { id: stranger } })).approvedQty).toBeNull();
    }
    expect((await owner.stockRequest.findUniqueOrThrow({ where: { id: mine.stockRequest } })).status).toBe('REQUESTED');

    expect((await approve(mine.stockRequestItem)).status).toBe(200);
    expect((await owner.stockRequestItem.findUniqueOrThrow({ where: { id: mine.stockRequestItem } })).approvedQty).toBe(0);
  });

  it("takes an order line only through the delivery's or invoice's own order", async () => {
    const spare = await owner.purchaseOrder.create({
      data: {
        tenantId: own.tenantId, orderNumber: `PO-${unique()}`, supplierId: mine.supplier, warehouseId: mine.warehouse,
        subtotal: 10, vatAmount: 2, totalAmount: 12,
        items: { create: { tenantId: own.tenantId, variantId: mine.variant, orderedQuantity: 1, unitCost: 10, vatAmount: 2, lineTotal: 12 } },
      },
      include: { items: true },
    });
    const otherOrdersLine = { ...mine, purchaseOrderItem: spare.items[0].id };
    const delivery = writes['receive a delivery'];
    const supplierInvoice = writes['enter a supplier invoice'];
    const receiptsBefore = await delivery.rows(own.tenantId);
    const invoicesBefore = await supplierInvoice.rows(own.tenantId);

    const receipt = await call(delivery.handler, { cookie: admin.cookie, body: delivery.body(otherOrdersLine) });
    expect([receipt.status, receipt.body.error]).toEqual([404, 'Sipariş kalemi bulunamadı.']);
    const invoice = await call(supplierInvoice.handler, { cookie: admin.cookie, body: supplierInvoice.body(otherOrdersLine) });
    expect([invoice.status, invoice.body.error]).toEqual([404, 'Fatura kalemi bu faturanın siparişine ya da mal kabulüne ait değil.']);
    expect(await delivery.rows(own.tenantId)).toBe(receiptsBefore);
    expect(await supplierInvoice.rows(own.tenantId)).toBe(invoicesBefore);
  });
});

// Intent: the reverse endpoint lets only a holder of STOCK_REVERSE undo a stock movement.
describe('undoing a stock movement', () => {
  it('needs STOCK_REVERSE: a manager who may adjust stock is refused and nothing is written', async () => {
    const quantity = async () =>
      (await owner.stockBalance.findFirstOrThrow({ where: { tenantId: own.tenantId, locationId: own.location.id, variantId: own.variant.id } })).quantity;
    const before = await quantity();
    const increase = await call(stockMovements.POST, {
      cookie: manager.cookie,
      body: {
        type: 'MANUAL_INCREASE',
        targetWarehouseId: own.warehouse.id,
        idempotencyKey: `acc-reverse-${run}`,
        items: [{ variantId: own.variant.id, targetLocationId: own.location.id, quantity: 4 }],
      },
    });
    expect(increase.status).toBe(200);
    const movementId = increase.body.data.id;
    const undo = (cookie: string) =>
      call(reverseMovement.POST, { cookie, id: movementId, body: { reason: 'Yanlış rafa sayılmış' } });

    const refused = await undo(manager.cookie);
    expect([refused.status, refused.body.error]).toEqual([403, "Bu işlem için 'STOCK_REVERSE' yetkisi gereklidir."]);
    expect(await owner.stockMovement.count({ where: { reversalOfMovementId: movementId } })).toBe(0);
    expect(await quantity()).toBe(before + 4);

    expect((await undo(admin.cookie)).status).toBe(200);
    expect(await owner.stockMovement.count({ where: { reversalOfMovementId: movementId } })).toBe(1);
    expect(await quantity()).toBe(before);
  });
});

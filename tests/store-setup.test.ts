// Intent (the captain's ask): a store sets itself up without the seed script, defines its company,
// branch, warehouse, shelf and register, gives a manager a PIN, and its settings are real.
// Runs in a database of its own that has only the migrations applied, on the runtime role.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireEnv } from './support/env';

const name = `setup_${Date.now()}`;
const inDatabase = (url: string) => {
  const target = new URL(url);
  target.pathname = `/${name}`;
  return target.toString();
};
const adminUrl = requireEnv('DATABASE_URL');
const ownerUrl = inDatabase(adminUrl);
process.env.RUNTIME_DATABASE_URL = inDatabase(requireEnv('RUNTIME_DATABASE_URL'));
process.env.SETUP_TOKEN = 'test-kurulum-anahtari-1234';

const server = new PrismaClient({ datasources: { db: { url: adminUrl } } });
const owner = new PrismaClient({ datasources: { db: { url: ownerUrl } } });

let routes: Awaited<ReturnType<typeof load>>;
const load = async () => ({
  setup: await import('@/app/api/setup/route'),
  login: await import('@/app/api/auth/login/route'),
  organization: await import('@/app/api/v1/organization/route'),
  companies: await import('@/app/api/v1/companies/route'),
  branches: await import('@/app/api/v1/branches/route'),
  warehouses: await import('@/app/api/v1/warehouses/route'),
  locations: await import('@/app/api/location/route'),
  registers: await import('@/app/api/v1/registers/route'),
  settings: await import('@/app/api/v1/settings/route'),
  users: await import('@/app/api/users/route'),
  pin: await import('@/app/api/v1/users/[id]/pin/route'),
  approval: await import('@/app/api/v1/pos/manager-override/route'),
  roles: await import('@/app/api/v1/roles/route'),
  role: await import('@/app/api/v1/roles/[id]/route'),
});

async function call(handler: any, body?: unknown, cookie?: string, options: { method?: string; id?: string } = {}) {
  const request = new NextRequest('http://localhost/api', {
    method: options.method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve({ id: options.id ?? 'x' }) });
  return {
    status: response.status as number,
    body: await response.json(),
    cookie: response.headers.get('set-cookie')?.match(/didim_session=[^;]+/)?.[0] as string | undefined,
  };
}

const FIRST_RUN = {
  setupToken: 'test-kurulum-anahtari-1234',
  storeName: 'Ege Giyim',
  adminName: 'Deniz Kaya',
  adminEmail: 'Deniz@ege.test',
  adminPassword: 'Ege-Sifresi-7!',
};

let admin: string;

beforeAll(async () => {
  await server.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: ownerUrl }, stdio: 'pipe' });
  routes = await load();
});

afterAll(async () => {
  await owner.$disconnect();
  const { prisma } = await import('@/lib/prisma');
  await prisma.$disconnect();
  await server.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
  await server.$disconnect();
});

describe('first run on an empty database', () => {
  it('creates nothing without the server setup key', async () => {
    const { status } = await call(routes.setup.POST, { ...FIRST_RUN, setupToken: 'yanlis-anahtar-000000' });
    expect(status).toBe(403);
    expect(await owner.tenant.count()).toBe(0);
  });

  it('creates one store and an administrator who can sign in, however many times it is sent', async () => {
    const both = await Promise.all([call(routes.setup.POST, FIRST_RUN), call(routes.setup.POST, FIRST_RUN)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await owner.tenant.count()).toBe(1);
    expect((await call(routes.setup.GET)).body.data.needed).toBe(false);

    const session = await call(routes.login.POST, { email: 'deniz@ege.test', password: 'Ege-Sifresi-7!' });
    expect(session.status).toBe(200);
    admin = session.cookie!;
    expect((await call(routes.setup.POST, { ...FIRST_RUN, adminEmail: 'baska@ege.test' })).status).toBe(409);
  });
});

describe('the store defines itself through the app', () => {
  it('creates company, branch, warehouse, shelf and register', async () => {
    const created = async (handler: any, body: unknown) => {
      const response = await call(handler, body, admin);
      expect(response.body, JSON.stringify(response.body)).toMatchObject({ success: true });
      return response.body.data;
    };
    const company = await created(routes.companies.POST, { name: 'Ege Giyim Ltd.', taxNumber: '1234567890' });
    const branch = await created(routes.branches.POST, { companyId: company.id, name: 'Merkez', code: 'merkez' });
    const warehouse = await created(routes.warehouses.POST, { branchId: branch.id, name: 'Mağaza', code: 'MGZ', type: 'STORE' });
    const shelf = { zone: 'a', aisle: '01', rack: '01', shelf: '01' };
    const location = await created(routes.locations.POST, { warehouseId: warehouse.id, ...shelf });
    // A second warehouse may use the same shelf codes.
    const back = await created(routes.warehouses.POST, { branchId: branch.id, name: 'Arka Depo', code: 'ARKA' });
    const second = await created(routes.locations.POST, { warehouseId: back.id, ...shelf });
    expect([location.barcode, second.barcode]).toEqual(['LOC-MGZ-A-01-01-01', 'LOC-ARKA-A-01-01-01']);
    await created(routes.registers.POST, {
      branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: location.id, code: 'kasa-01', name: 'Kasa 1',
    });

    const duplicate = await call(routes.branches.POST, { companyId: company.id, name: 'İkinci', code: 'MERKEZ' }, admin);
    expect(duplicate.status).toBe(409);
    // A count sheet matches codes with i, İ and I as one letter.
    await created(routes.warehouses.POST, { branchId: branch.id, name: 'İade', code: 'İADE' });
    const twin = await call(routes.warehouses.POST, { branchId: branch.id, name: 'İade 2', code: 'IADE' }, admin);
    expect(twin.status).toBe(409);
    const mismatched = await call(routes.registers.POST, {
      branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: second.id, code: 'KASA-02', name: 'Kasa 2',
    }, admin);
    expect(mismatched.body.error).toBe('Şube, depo ve raf birbiriyle uyuşmuyor.');

    const data = (await call(routes.organization.GET, undefined, admin)).body.data;
    expect([data.companies.length, data.branches.length, data.warehouses.length, data.registers.length]).toEqual([1, 1, 3, 1]);
  });

  it('refuses a parent from another store', async () => {
    const other = await owner.tenant.create({ data: { name: 'Başka Mağaza', code: 'BASKA' } });
    const company = await owner.company.create({ data: { tenantId: other.id, name: 'Başka A.Ş.' } });
    const { status } = await call(routes.branches.POST, { companyId: company.id, name: 'Sızma', code: 'SIZMA' }, admin);
    expect(status).toBe(404);
    expect(await owner.branch.count({ where: { companyId: company.id } })).toBe(0);
  });

  it('keeps settings under the keys the till reads', async () => {
    const settings = { receiptFooterText: 'Yine bekleriz.', cashDifferenceThreshold: 100, gs1Enabled: false, gs1CompanyPrefix: '' };
    await call(routes.settings.PUT, settings, admin, { method: 'PUT' });
    expect((await call(routes.settings.GET, undefined, admin)).body.data).toEqual(settings);
    const rows = await owner.systemSetting.findMany({ orderBy: { key: 'asc' } });
    expect(rows.map((r) => [r.key, r.value])).toEqual([
      ['GS1_CONFIG', '{"gs1Enabled":false,"gs1CompanyPrefix":""}'],
      ['cashDifferenceManagerApprovalThreshold', '100'],
      ['receiptFooterText', 'Yine bekleriz.'],
    ]);
    const negative = await call(routes.settings.PUT, { ...settings, cashDifferenceThreshold: -1 }, admin, { method: 'PUT' });
    expect(negative.status).toBe(400);
  });
});

describe('manager PIN', () => {
  it('lets a cashier get an approval recorded against the manager who owns the typed PIN', async () => {
    const add = async (email: string, roleName: string) => {
      const response = await call(routes.users.POST, { name: email, email, password: 'Personel-Sifresi-7', roleName }, admin);
      expect(response.status).toBe(200);
      return response.body.data.id as string;
    };
    const manager = await add('mudur@ege.test', 'MANAGER');
    const cashier = await add('kasiyer@ege.test', 'CASHIER');
    const second = await add('mudur2@ege.test', 'MANAGER');
    const setPin = (id: string, pin: string, cookie = admin) => call(routes.pin.PUT, { pin }, cookie, { method: 'PUT', id });

    expect((await setPin(cashier, '4821')).body.error).toBe('PIN yalnızca aktif bir yöneticiye atanabilir.');
    expect((await setPin(manager, '12ab')).status).toBe(400);
    expect((await setPin(manager, '4821')).status).toBe(200);
    expect((await setPin(second, '4821')).body.error).toBe('Bu PIN kullanılamaz. Başka bir PIN seçin.');
    const stored = await owner.user.findUniqueOrThrow({ where: { id: manager } });
    expect(stored.pinHash).toMatch(/^\$2/);

    // The users added above sign in with their own password, so it was not stored as typed.
    await owner.user.update({ where: { id: cashier }, data: { mustChangePassword: false } });
    const session = await call(routes.login.POST, { email: 'kasiyer@ege.test', password: 'Personel-Sifresi-7' });
    expect(session.status).toBe(200);
    expect((await setPin(manager, '9999', session.cookie)).status).toBe(403);

    const approval = await call(routes.approval.POST, { actionType: 'MAX_DISCOUNT_OVERRIDE', approverPin: '4821', reason: 'Kusurlu ürün indirimi', metadata: { discountPercent: 20 } }, session.cookie);
    expect(approval.body, JSON.stringify(approval.body)).toMatchObject({ success: true });
    const record = await owner.managerApproval.findFirstOrThrow();
    expect([record.approverUserId, record.requestedById]).toEqual([manager, cashier]);
  });
});

// Intent (the captain's ruling): the store's administrator adds and removes what each role can do.
describe('role permissions', () => {
  const roles = async () => (await call(routes.roles.GET, undefined, admin)).body.data as { id: string; name: string; permissions: string[] }[];
  const roleNamed = async (roleName: string) => (await roles()).find((r) => r.name === roleName)!;
  const save = (id: string, permissions: string[], cookie = admin) =>
    call(routes.role.PUT, { permissions }, cookie, { method: 'PUT', id });
  const signIn = async () =>
    (await call(routes.login.POST, { email: 'kasiyer@ege.test', password: 'Personel-Sifresi-7' })).cookie!;

  it('grants and removes a permission for a signed-in user from their next request', async () => {
    const session = await signIn();
    const reads = async () => (await call(routes.settings.GET, undefined, session)).status;
    const cashier = await roleNamed('CASHIER');
    expect(await reads()).toBe(403);
    // A permission added by a later version has no row in an existing store.
    await owner.permission.delete({ where: { code: 'SETTINGS_MANAGE' } });

    expect((await save(cashier.id, [...cashier.permissions, 'SETTINGS_MANAGE'])).status).toBe(200);
    expect(await reads()).toBe(200);
    expect((await save(cashier.id, cashier.permissions)).status).toBe(200);
    expect(await reads()).toBe(403);
    expect((await roleNamed('CASHIER')).permissions.sort()).toEqual(cashier.permissions.sort());

    const log = await owner.auditLog.findMany({ where: { action: 'ROLE_PERMISSIONS_UPDATE' }, orderBy: { createdAt: 'asc' } });
    expect(log.map((row) => row.details)).toEqual([
      { role: 'CASHIER', added: ['SETTINGS_MANAGE'], removed: [] },
      { role: 'CASHIER', added: [], removed: ['SETTINGS_MANAGE'] },
    ]);
  });

  it('refuses the administrator role, another store, an unknown code and a user without the permission', async () => {
    const before = await owner.rolePermission.count();
    expect((await save((await roleNamed('ADMIN')).id, [])).status).toBe(400);

    const other = await owner.tenant.findUniqueOrThrow({ where: { code: 'BASKA' } });
    const foreign = await owner.role.create({ data: { tenantId: other.id, name: 'CASHIER' } });
    expect((await save(foreign.id, ['SETTINGS_MANAGE'])).status).toBe(404);

    const cashier = await roleNamed('CASHIER');
    expect((await save(cashier.id, ['HER_SEY'])).status).toBe(400);
    const session = await signIn();
    expect((await save(cashier.id, ['USER_MANAGE'], session)).status).toBe(403);
    expect((await call(routes.roles.GET, undefined, session)).status).toBe(403);
    expect(await owner.rolePermission.count()).toBe(before);
  });

  // The manager starts with it (decided 15 December 2026, see docs/KARARLAR.md); the other roles are given it here.
  it('lets the administrator give a role the cost view the till checks, which only the manager starts with', async () => {
    const cashier = await roleNamed('CASHIER');
    const holders = (await roles()).filter((r) => r.name !== 'ADMIN' && r.permissions.includes('COST_VIEW'));
    expect(holders.map((r) => r.name)).toEqual(['MANAGER']);
    expect((await save(cashier.id, [...cashier.permissions, 'COST_VIEW'])).status).toBe(200);
    expect((await roleNamed('CASHIER')).permissions).toContain('COST_VIEW');
  });

  // Intent (a bug fix): adding a user asks for the user management permission, so a «Kullanıcı ekleme»
  // tick on the role screen let nobody add a user. That permission is no longer offered.
  it('does not give a role the user adding permission, which adding a user does not check', async () => {
    const cashier = await roleNamed('CASHIER');
    const logged = await owner.auditLog.count({ where: { action: 'ROLE_PERMISSIONS_UPDATE' } });

    expect((await save(cashier.id, [...cashier.permissions, 'USER_CREATE'])).status).toBe(200);

    expect((await roleNamed('CASHIER')).permissions).not.toContain('USER_CREATE');
    expect(await owner.auditLog.count({ where: { action: 'ROLE_PERMISSIONS_UPDATE' } })).toBe(logged);
  });
});

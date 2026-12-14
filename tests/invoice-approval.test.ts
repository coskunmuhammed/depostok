// Intent (the approved invoice mismatch plan, part 2): a difference is settled only by someone holding
// INVOICE_APPROVE, with a written reason, and the match result it was decided on can no longer change.
// Real route handlers on the runtime database role, so permissions, row level security and triggers all apply.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { requireEnv } from './support/env';
import { prisma as runtime, runAsTenant } from '@/lib/prisma';
import { DEFAULT_ROLE_PERMISSIONS, type PermissionCode } from '@/lib/permissions';
import { approvePurchaseOrder, createPurchaseOrder } from '@/lib/services/purchase-order-service';
import { POST as login } from '@/app/api/auth/login/route';
import * as invoices from '@/app/api/v1/invoices/route';
import * as matching from '@/app/api/v1/invoices/[id]/match/route';
import * as approving from '@/app/api/v1/invoices/[id]/approve/route';
import * as rejecting from '@/app/api/v1/invoices/[id]/reject/route';
import { getDashboardSummary } from '@/lib/services/dashboard-service';

const owner = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const run = `${Date.now()}`;
const PASSWORD = 'Kiyi-Sifresi-7!';

type Handler = (request: NextRequest, context: any) => Promise<Response>;
type User = { id: string; name: string; cookie: string };

let tenantId: string;
let supplierId: string;
let warehouseId: string;
let variantId: string;
let admin: User;
let manager: User;
let recorder: User; // records and matches invoices but may not decide them
let approver: User; // decides only

async function call(handler: Handler, options: { user?: User; id?: string; body?: unknown } = {}) {
  const request = new NextRequest('http://localhost/api', {
    method: options.body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(options.user ? { cookie: options.user.cookie } : {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await handler(request, { params: Promise.resolve({ id: options.id ?? 'x' }) });
  const cookie = response.headers.get('set-cookie')?.match(/didim_session=[^;]+/)?.[0];
  return { status: response.status, body: await response.json(), cookie };
}

async function createUser(name: string, codes: PermissionCode[], roleName = name): Promise<User> {
  const rows = await owner.permission.findMany({ where: { code: { in: codes } } });
  expect(rows).toHaveLength(codes.length);
  const role = await owner.role.create({
    data: { tenantId, name: roleName, rolePermissions: { create: rows.map((p) => ({ permissionId: p.id })) } },
  });
  const email = `${roleName.toLowerCase().replace(/[^a-z]/g, '')}-${run}@ege.test`;
  const user = await owner.user.create({
    data: {
      tenantId,
      name,
      email,
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      mustChangePassword: false,
      userRoles: { create: { roleId: role.id } },
    },
  });
  const session = await call(login, { body: { email, password: PASSWORD } });
  expect(session.status).toBe(200);
  return { id: user.id, name, cookie: session.cookie! };
}

/** 10 shirts ordered at 180; the invoice bills `unitPrice` and is matched unless `match` is false. */
async function invoice(unitPrice: number, { match = true, by = admin } = {}) {
  const order = await runAsTenant(tenantId, async () => {
    const created = await createPurchaseOrder(tenantId, admin.id, {
      supplierId,
      warehouseId,
      items: [{ variantId, orderedQuantity: 10, unitCost: 180 }],
    });
    await approvePurchaseOrder(tenantId, admin.id, created.id);
    return created;
  });
  const created = await call(invoices.POST, {
    user: by,
    body: {
      supplierInvoiceNumber: `FTR-${run}-${Math.floor(Math.random() * 1e6)}`,
      supplierId,
      purchaseOrderId: order.id,
      invoiceDate: '2026-12-14',
      items: [{ purchaseOrderItemId: order.items[0].id, variantId, invoicedQuantity: 10, unitPrice }],
    },
  });
  expect(created.status).toBe(201);
  const id: string = created.body.data.id;
  if (match) expect((await call(matching.POST, { user: by, id, body: {} })).status).toBe(200);
  return id;
}

const stored = (id: string) =>
  owner.invoiceRecord.findUniqueOrThrow({ where: { id }, include: { snapshot: true } });

beforeAll(async () => {
  const tenant = await owner.tenant.create({ data: { name: 'Ege Mağaza', code: `APPR-${run}` } });
  tenantId = tenant.id;
  const company = await owner.company.create({ data: { tenantId, name: 'Ege Mağaza A.Ş.' } });
  const branch = await owner.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  warehouseId = (await owner.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: 'ANA' } })).id;
  supplierId = (await owner.supplier.create({ data: { tenantId, company: 'Ege Tekstil' } })).id;
  const product = await owner.product.create({
    data: { tenantId, name: 'Keten Gömlek', mainSku: `KG-${run}`, purchasePrice: 180, salePrice: 450 },
  });
  variantId = (
    await owner.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `KG-${run}-M`, size: 'M', color: 'Beyaz' },
    })
  ).id;

  admin = await createUser('Selin Aydın', DEFAULT_ROLE_PERMISSIONS.ADMIN, 'ADMIN');
  manager = await createUser('Murat Kaya', DEFAULT_ROLE_PERMISSIONS.MANAGER, 'MANAGER');
  recorder = await createUser('Ece Demir', ['INVOICE_MATCH_MANAGE'], 'MUHASEBE');
  approver = await createUser('Can Yıldız', ['INVOICE_APPROVE'], 'ONAYCI');
});

afterAll(async () => {
  const guarded = ['AuditLog', 'InvoiceRecord', 'MatchResultSnapshot', 'PurchaseOrder'];
  for (const table of guarded) await owner.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER USER`);
  try {
    // Invoices first: they hold their users, which the tenant cascade would otherwise remove under them.
    await owner.invoiceRecord.deleteMany({ where: { tenantId } });
    await owner.tenant.delete({ where: { id: tenantId } });
  } finally {
    for (const table of guarded) await owner.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER USER`);
    await owner.$disconnect();
  }
});

describe('approving or rejecting an invoice difference', () => {
  it('is refused to a user without INVOICE_APPROVE, and the invoice stays as it was', async () => {
    const id = await invoice(200);
    for (const route of [approving, rejecting]) {
      const refused = await call(route.POST, { user: recorder, id, body: { reason: 'Fiyat artışı' } });
      expect(refused.status).toBe(403);
      expect((await call(route.POST, { id, body: { reason: 'Fiyat artışı' } })).status).toBe(401);
    }
    expect(await stored(id)).toMatchObject({ status: 'PRICE_MISMATCH', decidedById: null });
  });

  it('lets a user holding only INVOICE_APPROVE read the list, without password hashes, but not record or match', async () => {
    const id = await invoice(200);
    const list = await call(invoices.GET, { user: approver });
    expect(list.status).toBe(200);
    expect(list.body.data.find((i: any) => i.id === id).createdBy).toEqual({ name: 'Selin Aydın' });
    expect((await call(matching.POST, { user: approver, id, body: {} })).status).toBe(403);
    expect((await call(invoices.POST, { user: approver, body: {} })).status).toBe(403);
  });

  it('asks for a reason that is more than blank space', async () => {
    const id = await invoice(200);
    for (const route of [approving, rejecting]) {
      for (const body of [{}, { reason: '' }, { reason: '  \n\t ' }]) {
        const refused = await call(route.POST, { user: manager, id, body });
        expect([refused.status, refused.body.error]).toEqual([400, 'Gerekçe zorunludur.']);
      }
    }
    expect((await stored(id)).status).toBe('PRICE_MISMATCH');
  });

  it('works only on an invoice with a difference', async () => {
    const agreed = await invoice(180);
    const unmatched = await invoice(200, { match: false });
    for (const [id, current] of [[agreed, 'Eşleşti'], [unmatched, 'İnceleme Bekliyor']]) {
      for (const route of [approving, rejecting]) {
        const refused = await call(route.POST, { user: manager, id, body: { reason: 'Fiyat artışı' } });
        expect([refused.status, refused.body.error]).toEqual([
          409,
          `Yalnızca fark çıkmış fatura onaylanabilir veya reddedilebilir. (Mevcut: ${current})`,
        ]);
      }
    }
    expect((await stored(agreed)).status).toBe('MATCHED');
    expect((await stored(unmatched)).status).toBe('MANUAL_REVIEW');
  });

  it.each([
    ['an approval', approving, 'APPROVED', 'INVOICE_APPROVE', 'Onaylanmış'],
    ['a rejection', rejecting, 'REJECTED', 'INVOICE_REJECT', 'Reddedilmiş'],
  ])('records %s with who, when and why, and keeps the match result', async (_, route, status, action, word) => {
    // The person who recorded the invoice may decide it; both are kept.
    const id = await invoice(200, { by: admin });
    const before = await stored(id);
    // The service, not its route: the route keeps a summary for 15 seconds.
    const errors = async () => (await runAsTenant(tenantId, () => getDashboardSummary({ tenantId }))).invoiceMatchErrors;
    const open = await errors();
    const started = Date.now();

    const decided = await call(route.POST, { user: admin, id, body: { reason: '  Tedarikçiyle konuşuldu.  ' } });
    expect(decided.status).toBe(200);

    const after = await stored(id);
    expect(after).toMatchObject({ status, createdById: admin.id, decidedById: admin.id, decisionReason: 'Tedarikçiyle konuşuldu.' });
    expect(after.decidedAt!.getTime()).toBeGreaterThanOrEqual(started);
    expect(after.snapshot).toEqual(before.snapshot);
    const audit = await owner.auditLog.findFirstOrThrow({ where: { tenantId, entityId: id, action } });
    expect(audit).toMatchObject({
      userId: admin.id,
      details: { previousStatus: 'PRICE_MISMATCH', status, reason: 'Tedarikçiyle konuşuldu.' },
    });
    expect(await errors()).toBe(open - 1);

    const rematch = await call(matching.POST, { user: admin, id, body: {} });
    expect([rematch.status, rematch.body.error]).toEqual([
      409,
      `${word} bir fatura yeniden eşleştirilemez; eşleştirme sonucu korunur.`,
    ]);
    for (const other of [approving, rejecting]) {
      expect((await call(other.POST, { user: manager, id, body: { reason: 'Yeniden' } })).status).toBe(409);
    }
    expect(await stored(id)).toEqual(after);
  });

  it('is protected by the database against the runtime role changing or removing a decided record', async () => {
    const id = await invoice(200);
    expect((await call(approving.POST, { user: manager, id, body: { reason: 'Kabul' } })).status).toBe(200);
    const before = await stored(id);

    const writes = [
      () => runtime.invoiceRecord.update({ where: { id }, data: { status: 'PRICE_MISMATCH' } }),
      () => runtime.invoiceRecord.update({ where: { id }, data: { decisionReason: 'Başka' } }),
      () => runtime.matchResultSnapshot.update({ where: { invoiceId: id }, data: { totalDifference: 0 } }),
      () => runtime.matchResultSnapshot.delete({ where: { invoiceId: id } }),
      () => runtime.invoiceRecord.delete({ where: { id } }),
    ];
    for (const write of writes) {
      await expect(runAsTenant(tenantId, async () => await write())).rejects.toThrow(/Onaylanmış veya reddedilmiş/);
    }
    expect(await stored(id)).toEqual(before);
  });

  it('cannot be sidestepped by matching with tolerances of the caller’s own', async () => {
    const id = await invoice(200);
    const rematch = await call(matching.POST, {
      user: recorder,
      id,
      body: { unitPriceTolerance: 1000, totalAmountTolerance: 100000, vatAmountTolerance: 100000, quantityTolerance: 100 },
    });
    expect(rematch.status).toBe(200);
    expect((await stored(id)).status).toBe('PRICE_MISMATCH');
  });
});

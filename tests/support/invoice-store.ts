// A tenant of its own with four kinds of user and one shirt ordered at 180, for the invoice route tests. The
// routes run on the runtime database role, so permissions, row level security and triggers all apply.
import { expect } from 'vitest';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { requireEnv } from './env';
import { runAsTenant } from '@/lib/prisma';
import { DEFAULT_ROLE_PERMISSIONS, type PermissionCode } from '@/lib/permissions';
import { approvePurchaseOrder, createPurchaseOrder } from '@/lib/services/purchase-order-service';
import { POST as login } from '@/app/api/auth/login/route';

const PASSWORD = 'Kiyi-Sifresi-7!';

type Handler = (request: NextRequest, context: any) => Promise<Response>;
export type User = { id: string; name: string; cookie: string };

export async function call(
  handler: Handler,
  options: { user?: User; id?: string; body?: unknown; method?: 'PUT' } = {}
) {
  const request = new NextRequest('http://localhost/api', {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', ...(options.user ? { cookie: options.user.cookie } : {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await handler(request, { params: Promise.resolve({ id: options.id ?? 'x' }) });
  const cookie = response.headers.get('set-cookie')?.match(/didim_session=[^;]+/)?.[0];
  return { status: response.status, body: await response.json(), cookie };
}

/** `code` keeps the tenant and its e-mail addresses apart from other files' and earlier runs'. */
export async function invoiceStore(code: string) {
  const owner = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
  const run = `${Date.now()}`;

  const tenant = await owner.tenant.create({ data: { name: 'Ege Mağaza', code: `${code}-${run}` } });
  const tenantId = tenant.id;
  const company = await owner.company.create({ data: { tenantId, name: 'Ege Mağaza A.Ş.' } });
  const branch = await owner.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  const warehouseId = (await owner.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Ana Depo', code: 'ANA' } })).id;
  const supplierId = (await owner.supplier.create({ data: { tenantId, company: 'Ege Tekstil' } })).id;
  const product = await owner.product.create({
    data: { tenantId, name: 'Keten Gömlek', mainSku: `KG-${run}`, purchasePrice: 180, salePrice: 450 },
  });
  const variantId = (
    await owner.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `KG-${run}-M`, size: 'M', color: 'Beyaz' },
    })
  ).id;

  async function createUser(name: string, codes: PermissionCode[], roleName = name): Promise<User> {
    const rows = await owner.permission.findMany({ where: { code: { in: codes } } });
    expect(rows).toHaveLength(codes.length);
    const role = await owner.role.create({
      data: { tenantId, name: roleName, rolePermissions: { create: rows.map((p) => ({ permissionId: p.id })) } },
    });
    const email = `${roleName.toLowerCase().replace(/[^a-z]/g, '')}-${code.toLowerCase()}-${run}@ege.test`;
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

  const admin = await createUser('Selin Aydın', DEFAULT_ROLE_PERMISSIONS.ADMIN, 'ADMIN');
  const manager = await createUser('Murat Kaya', DEFAULT_ROLE_PERMISSIONS.MANAGER, 'MANAGER');
  // Records and matches invoices but may not decide them.
  const recorder = await createUser('Ece Demir', ['INVOICE_MATCH_MANAGE'], 'MUHASEBE');
  // Decides only.
  const approver = await createUser('Can Yıldız', ['INVOICE_APPROVE'], 'ONAYCI');

  /** An approved order for 10 shirts at 180, with `discountAmount` off the line. */
  const order = (discountAmount = 0) =>
    runAsTenant(tenantId, async () => {
      const created = await createPurchaseOrder(tenantId, admin.id, {
        supplierId,
        warehouseId,
        items: [{ variantId, orderedQuantity: 10, unitCost: 180, discountAmount }],
      });
      await approvePurchaseOrder(tenantId, admin.id, created.id);
      return created;
    });

  async function remove() {
    const guarded = ['AuditLog', 'GoodsReceipt', 'InvoiceRecord', 'MatchResultSnapshot', 'PurchaseOrder'];
    for (const table of guarded) await owner.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER USER`);
    try {
      // Invoices first: they hold their users, which the tenant cascade would otherwise remove under them.
      await owner.invoiceRecord.deleteMany({ where: { tenantId } });
      await owner.goodsReceipt.deleteMany({ where: { tenantId } });
      await owner.tenant.delete({ where: { id: tenantId } });
    } finally {
      for (const table of guarded) await owner.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER USER`);
      await owner.$disconnect();
    }
  }

  return { owner, run, tenantId, supplierId, warehouseId, variantId, admin, manager, recorder, approver, order, remove };
}

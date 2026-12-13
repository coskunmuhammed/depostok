// Intent (the task's ask): the till takes gift cards and loyalty points and records cash put in or
// taken out of the drawer. Money held on a card or in points is spent only with a completed sale, and
// the drawer's expected cash follows what really went in and out of it.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { openRegisterSession } from '@/lib/services/register-service';
import { completeSale } from '@/lib/services/pos-service';
import { processSalesReturn } from '@/lib/services/sales-return-service';
import { createCashMovement, calculateExpectedSessionCash } from '@/lib/services/cash-movement-service';
import { DEFAULT_ROLE_PERMISSIONS } from '@/lib/permissions';

const run = `${Date.now()}`;
const tenantId = `till-${run}`;
let auth: AuthContext;
let registerId: string;
let sessionId: string;
let variantId: string;
let locationId: string;
let customerId: string;

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Sahil Mağaza', code: `TILL-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Sahil A.Ş.' } });
  const branch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  const warehouse = await prisma.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Mağaza', code: `TILL-WH-${run}`, type: 'STORE' } });
  const location = await prisma.location.create({
    data: { tenantId, warehouseId: warehouse.id, zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01', barcode: `TILL-LOC-${run}` },
  });
  locationId = location.id;
  const register = await prisma.cashRegister.create({
    data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: locationId, code: 'KASA-1', name: 'Kasa 1' },
  });
  registerId = register.id;
  const product = await prisma.product.create({
    data: { tenantId, name: 'Keten Gömlek', mainSku: `TILL-${run}`, purchasePrice: 210, salePrice: 500, vatRate: 20 },
  });
  variantId = (await prisma.productVariant.create({ data: { tenantId, productId: product.id, variantSku: `TILL-${run}-M`, size: 'M', color: 'Beyaz' } })).id;
  await prisma.stockBalance.create({ data: { tenantId, locationId, variantId, quantity: 20 } });
  const user = await prisma.user.create({ data: { tenantId, email: `till-${run}@didim.test`, name: 'Elif Kasiyer', passwordHash: 'x' } });
  auth = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;
  customerId = (await prisma.customer.create({
    data: { tenantId, customerCode: `TILL-${run}`, firstName: 'Deniz', lastName: 'Aksoy', loyaltyAccount: { create: { tenantId, pointsBalance: 50 } } },
  })).id;
  await prisma.giftCard.create({ data: { tenantId, code: `GC-TILL-${run}`, initialBalance: 100, currentBalance: 100 } });
  sessionId = (await openRegisterSession(auth, registerId, 500)).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

const sell = (key: string, payments: { paymentType: string; amount: number; referenceNo?: string }[]) =>
  completeSale(auth, {
    registerId,
    registerSessionId: sessionId,
    customerId,
    idempotencyKey: `${key}-${run}`,
    items: [{ variantId, quantity: 1, sourceLocationId: locationId }],
    payments: payments as any,
  });

const balances = async () => ({
  card: Number((await prisma.giftCard.findFirstOrThrow({ where: { tenantId } })).currentBalance),
  points: Number((await prisma.loyaltyAccount.findUniqueOrThrow({ where: { customerId } })).pointsBalance),
  sales: await prisma.sale.count({ where: { tenantId } }),
});

describe('money taken at the till', () => {
  it('leaves the card and the points untouched when the sale cannot be paid', async () => {
    const card = { paymentType: 'GIFT_CARD', amount: 100, referenceNo: `GC-TILL-${run}` };
    await expect(sell('short-points', [card, { paymentType: 'LOYALTY_POINTS', amount: 80 }, { paymentType: 'CASH', amount: 320 }]))
      .rejects.toThrow(/puan/i);
    expect(await balances()).toEqual({ card: 100, points: 50, sales: 0 });

    await expect(sell('short-card', [{ ...card, amount: 150 }, { paymentType: 'CASH', amount: 350 }]))
      .rejects.toThrow(/yetersiz bakiye/);
    expect(await balances()).toEqual({ card: 100, points: 50, sales: 0 });
  });

  it('takes a returned cash sale back out of the drawer and takes its points back', async () => {
    const sale = await sell('cash', [{ paymentType: 'CASH', amount: 500 }]);
    expect((await balances()).points).toBe(55);
    expect((await calculateExpectedSessionCash(tenantId, sessionId)).expectedCash).toBe(1000);

    const [line] = sale!.items;
    await processSalesReturn(auth, { saleId: sale!.id, items: [{ saleItemId: line.id, variantId, quantity: 1 }] });
    expect((await calculateExpectedSessionCash(tenantId, sessionId)).expectedCash).toBe(500);
    expect((await balances()).points).toBe(50);
  });

  it('refuses a drawer movement of a kind only sales and returns may book', async () => {
    await expect(createCashMovement(auth, { registerSessionId: sessionId, type: 'SALE_CASH_IN', amount: 100, reason: 'Elle giriş' }))
      .rejects.toThrow('Geçersiz kasa hareketi türü.');
    expect((await calculateExpectedSessionCash(tenantId, sessionId)).expectedCash).toBe(500);
  });

  // The owner's choice (docs/KARARLAR.md): a new store's manager records drawer cash, a cashier does not.
  it('lets the default manager role, not the default cashier role, put cash in and take it out', async () => {
    const as = (role: 'MANAGER' | 'CASHIER') => ({ ...auth, roles: [role], permissions: DEFAULT_ROLE_PERMISSIONS[role] }) as AuthContext;
    const move = (role: 'MANAGER' | 'CASHIER', type: 'CASH_IN' | 'CASH_OUT') =>
      createCashMovement(as(role), { registerSessionId: sessionId, type, amount: 200, reason: 'Bozuk para takviyesi' });

    await expect(move('CASHIER', 'CASH_IN')).rejects.toThrow(/RETAIL_CASH_IN/);
    await expect(move('CASHIER', 'CASH_OUT')).rejects.toThrow(/RETAIL_CASH_OUT/);
    await move('MANAGER', 'CASH_IN');
    expect((await calculateExpectedSessionCash(tenantId, sessionId)).expectedCash).toBe(700);
    await move('MANAGER', 'CASH_OUT');
    expect((await calculateExpectedSessionCash(tenantId, sessionId)).expectedCash).toBe(500);
  });
});

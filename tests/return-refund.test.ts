// Intent (the task's ask): when a sale paid with a gift card or loyalty points is returned, the returned
// share of the spent balance goes back on the card and the points account, and the return screen can show
// beforehand what goes back and how.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { openRegisterSession } from '@/lib/services/register-service';
import { completeSale } from '@/lib/services/pos-service';
import { previewSalesReturn, processSalesReturn } from '@/lib/services/sales-return-service';
import { calculateExpectedSessionCash } from '@/lib/services/cash-movement-service';

const run = `${Date.now()}`;
const tenantId = `refund-${run}`;
let auth: AuthContext;
let registerId: string;
let sessionId: string;
let variantId: string;
let locationId: string;
let cards = 0;

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Liman Mağaza', code: `REFUND-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Liman A.Ş.' } });
  const branch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  const warehouse = await prisma.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Mağaza', code: `REF-WH-${run}`, type: 'STORE' } });
  locationId = (await prisma.location.create({
    data: { tenantId, warehouseId: warehouse.id, zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01', barcode: `REF-LOC-${run}` },
  })).id;
  registerId = (await prisma.cashRegister.create({
    data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: locationId, code: 'KASA-1', name: 'Kasa 1' },
  })).id;
  const product = await prisma.product.create({
    data: { tenantId, name: 'Keten Gömlek', mainSku: `REF-${run}`, purchasePrice: 210, salePrice: 500, vatRate: 20 },
  });
  variantId = (await prisma.productVariant.create({ data: { tenantId, productId: product.id, variantSku: `REF-${run}-M`, size: 'M', color: 'Beyaz' } })).id;
  await prisma.stockBalance.create({ data: { tenantId, locationId, variantId, quantity: 20 } });
  const user = await prisma.user.create({ data: { tenantId, email: `refund-${run}@didim.test`, name: 'Elif Kasiyer', passwordHash: 'x' } });
  auth = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;
  sessionId = (await openRegisterSession(auth, registerId, 500)).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function giftCard(balance: number) {
  const code = `GC-REF-${run}-${++cards}`;
  const card = await prisma.giftCard.create({ data: { tenantId, code, initialBalance: balance, currentBalance: balance } });
  return { id: card.id, code };
}

async function customerWithPoints(points: number) {
  const customer = await prisma.customer.create({
    data: {
      tenantId, customerCode: `REF-${run}-${++cards}`, firstName: 'Deniz', lastName: 'Aksoy',
      loyaltyAccount: { create: { tenantId, pointsBalance: points, lifetimeEarned: points } },
    },
  });
  return customer.id;
}

const sell = (
  key: string,
  quantity: number,
  payments: { paymentType: string; amount: number; referenceNo?: string }[],
  customerId?: string
) =>
  completeSale(auth, {
    registerId,
    registerSessionId: sessionId,
    customerId,
    idempotencyKey: `${key}-${run}`,
    items: [{ variantId, quantity, sourceLocationId: locationId }],
    payments: payments as any,
  });

const returnOne = (saleId: string, saleItemId: string) =>
  processSalesReturn(auth, { saleId, registerId, items: [{ saleItemId, variantId, quantity: 1 }] });

const expectedCash = async () => (await calculateExpectedSessionCash(tenantId, sessionId)).expectedCash;

describe('a return of a sale paid with a gift card or points', () => {
  it('puts the gift card share back on the card and takes only the cash share out of the drawer', async () => {
    const card = await giftCard(300);
    const cashBefore = await expectedCash();
    const sale = (await sell('card', 1, [
      { paymentType: 'GIFT_CARD', amount: 300, referenceNo: card.code },
      { paymentType: 'CASH', amount: 200 },
    ]))!;
    expect(await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ status: 'FULLY_REDEEMED' });

    const taken = (await returnOne(sale.id, sale.items[0].id))!;

    const after = await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id }, include: { transactions: true } });
    expect([Number(after.currentBalance), after.status]).toEqual([300, 'ACTIVE']);
    const putBack = after.transactions.filter((t) => t.referenceType === 'SalesReturn');
    expect(putBack.map((t) => [t.type, Number(t.amount), t.referenceId])).toEqual([['REFUND', 300, taken.id]]);
    expect(await expectedCash()).toBe(cashBefore);
  });

  it('puts the points it spent back on the customer’s account', async () => {
    const customerId = await customerWithPoints(100);
    const sale = (await sell('points', 1, [
      { paymentType: 'LOYALTY_POINTS', amount: 100 },
      { paymentType: 'CASH', amount: 400 },
    ], customerId))!;
    const account = () => prisma.loyaltyAccount.findUniqueOrThrow({ where: { customerId } });
    // The 100 points are spent and the 400 ₺ paid in money earns 4.
    expect(Number((await account()).pointsBalance)).toBe(4);

    const taken = (await returnOne(sale.id, sale.items[0].id))!;

    // The 4 earned points go and the 100 spent come back.
    const after = await account();
    expect([Number(after.pointsBalance), Number(after.lifetimeSpent)]).toEqual([100, 0]);
    const putBack = await prisma.loyaltyTransaction.findMany({ where: { tenantId, referenceType: 'SalesReturn', referenceId: taken.id, type: 'REFUND' } });
    expect(putBack.map((t) => Number(t.points))).toEqual([100]);
  });

  it('gives each way of paying exactly what it paid over returns taken one piece at a time', async () => {
    const card = await giftCard(1000);
    const sale = (await sell('steps', 3, [
      { paymentType: 'GIFT_CARD', amount: 1000, referenceNo: card.code },
      { paymentType: 'CASH', amount: 500 },
    ]))!;

    const shares: Array<[number, number]> = [];
    for (let piece = 0; piece < 3; piece++) {
      const taken = (await returnOne(sale.id, sale.items[0].id))!;
      const onCard = await prisma.giftCardTransaction.findFirstOrThrow({ where: { referenceType: 'SalesReturn', referenceId: taken.id } });
      const outOfDrawer = await prisma.cashMovement.findFirstOrThrow({ where: { referenceType: 'SalesReturn', referenceId: taken.id } });
      shares.push([Number(onCard.amount), Number(outOfDrawer.amount)]);
    }

    // A third of 1000,00 and of 500,00 does not divide into kuruş; the odd kuruş move so that the three
    // returns add up to exactly what the card and the cash paid.
    expect(shares).toEqual([[333.33, 166.67], [333.34, 166.66], [333.33, 166.67]]);
    expect(Number((await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id } })).currentBalance)).toBe(1000);
  });

  it('shows beforehand what a return gives back and how, without writing anything', async () => {
    const card = await giftCard(300);
    const customerId = await customerWithPoints(100);
    const sale = (await sell('preview', 1, [
      { paymentType: 'GIFT_CARD', amount: 300, referenceNo: card.code },
      { paymentType: 'LOYALTY_POINTS', amount: 100 },
      { paymentType: 'CASH', amount: 100 },
    ], customerId))!;
    const state = async () => ({
      card: Number((await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id } })).currentBalance),
      points: Number((await prisma.loyaltyAccount.findUniqueOrThrow({ where: { customerId } })).pointsBalance),
      returns: await prisma.salesReturn.count({ where: { saleId: sale.id } }),
      stock: (await prisma.stockBalance.findFirstOrThrow({ where: { variantId, locationId } })).quantity,
    });
    const before = await state();
    const items = [{ saleItemId: sale.items[0].id, variantId, quantity: 1 }];

    const preview = await previewSalesReturn(auth, { saleId: sale.id, items });

    expect(preview).toEqual({
      total: 500,
      lines: [
        { paymentType: 'CASH', amount: 100 },
        { paymentType: 'GIFT_CARD', amount: 300, cardCode: `****-${card.code.slice(-4)}`, cardUsable: true },
        { paymentType: 'LOYALTY_POINTS', amount: 100, points: 100 },
      ],
      // 400 ₺ was paid in money, so the sale earned 4 points.
      pointsTakenBack: 4,
    });
    expect(await state()).toEqual(before);
    expect((await processSalesReturn(auth, { saleId: sale.id, registerId, items }))!.refund).toEqual(preview);
  });
});

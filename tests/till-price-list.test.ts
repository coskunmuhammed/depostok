// Intent (the task's ask): the price in the price list tied to a customer group is the price the till charges
// once a customer of that group is selected. No other list, and no list for another customer, changes it.
// Fixed defect: a group list bound to one branch priced sales at every branch's registers.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { openRegisterSession } from '@/lib/services/register-service';
import { completeSale, getTillPrices, lookupPosProduct } from '@/lib/services/pos-service';
import { resolveRetailPrice } from '@/lib/services/price-service';
import { DEFAULT_ROLE_PERMISSIONS } from '@/lib/permissions';

const run = `${Date.now()}`;
const tenantId = `plist-${run}`;
const DAY = 24 * 60 * 60 * 1000;
let admin: AuthContext;
let cashier: AuthContext;
let registerId: string;
let sessionId: string;
let groupId: string;
let member: string;
let loner: string;
let otherMember: string;
let stranger: string;
const sku: Record<string, string> = {};

async function variant(name: string, salePrice: number) {
  const product = await prisma.product.create({
    data: { tenantId, name, mainSku: `${name}-${run}`, purchasePrice: 100, salePrice, vatRate: 20 },
  });
  const created = await prisma.productVariant.create({
    data: { tenantId, productId: product.id, variantSku: `${name}-${run}-M`, size: 'M', color: 'Beyaz' },
  });
  await prisma.barcode.create({ data: { tenantId, variantId: created.id, code: `B-${name}-${run}`, isPrimary: true } });
  const location = await prisma.location.findFirstOrThrow({ where: { tenantId } });
  await prisma.stockBalance.create({ data: { tenantId, locationId: location.id, variantId: created.id, quantity: 20 } });
  sku[name] = created.id;
}

async function list(code: string, data: Record<string, unknown>, items: { variant: string; price: number; validTo?: Date }[]) {
  await prisma.priceList.create({
    data: {
      tenantId, name: `Liste ${code}`, code: `${code}-${run}`, ...data,
      items: { create: items.map((i) => ({ variantId: sku[i.variant], price: i.price, validTo: i.validTo })) },
    },
  });
}

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Kıyı Butik', code: `PLIST-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Kıyı A.Ş.' } });
  const branch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  const otherBranch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Sahil', code: 'SAHIL' } });
  const warehouse = await prisma.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Mağaza', code: `PL-WH-${run}`, type: 'STORE' } });
  const location = await prisma.location.create({
    data: { tenantId, warehouseId: warehouse.id, zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01', barcode: `PL-LOC-${run}` },
  });
  registerId = (await prisma.cashRegister.create({
    data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: location.id, code: 'KASA-1', name: 'Kasa 1' },
  })).id;
  const user = await prisma.user.create({ data: { tenantId, email: `plist-${run}@didim.test`, name: 'Ece Kasiyer', passwordHash: 'x' } });
  admin = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;
  cashier = { ...admin, roles: ['CASHIER'], permissions: DEFAULT_ROLE_PERMISSIONS.CASHIER } as AuthContext;

  // Each product is priced by exactly one kind of list, so each one shows one rule.
  await variant('GOMLEK', 500); // the group's active list: 400
  await variant('KEMER', 250); // the group's list, but the list is inactive
  await variant('SAPKA', 300); // the group's list, but the list ended yesterday
  await variant('CANTA', 800); // the group's list, but the item's own price ended yesterday
  await variant('ATKI', 200); // only another group's list
  await variant('CORAP', 50); // only a list for every customer, tied to no group
  await variant('CEKET', 1500); // two lists of the group: priority 5 at 1200 wins over priority 1 at 1300
  await variant('ETEK', 600); // the group's list kept in euros
  await variant('YELEK', 700); // the group's list bound to this register's branch: 550
  await variant('HIRKA', 900); // the group's list bound to another branch

  const group = await prisma.customerGroup.create({ data: { tenantId, name: 'Toptancılar', code: 'TOPTAN' } });
  groupId = group.id;
  const other = await prisma.customerGroup.create({ data: { tenantId, name: 'Personel', code: 'PERSONEL' } });
  const yesterday = new Date(Date.now() - DAY);

  await list('TOPTAN', { customerGroupId: groupId }, [
    { variant: 'GOMLEK', price: 400 },
    { variant: 'CANTA', price: 600, validTo: yesterday },
    { variant: 'CEKET', price: 1300 },
  ]);
  await list('TOPTAN-ONCELIKLI', { customerGroupId: groupId, priority: 5 }, [{ variant: 'CEKET', price: 1200 }]);
  await list('TOPTAN-PASIF', { customerGroupId: groupId, status: 'INACTIVE' }, [{ variant: 'KEMER', price: 150 }]);
  await list('TOPTAN-BITTI', { customerGroupId: groupId, endAt: yesterday }, [{ variant: 'SAPKA', price: 200 }]);
  await list('TOPTAN-EURO', { customerGroupId: groupId, currency: 'EUR' }, [{ variant: 'ETEK', price: 15 }]);
  await list('TOPTAN-MERKEZ', { customerGroupId: groupId, branchId: branch.id }, [{ variant: 'YELEK', price: 550 }]);
  await list('TOPTAN-SAHIL', { customerGroupId: groupId, branchId: otherBranch.id }, [{ variant: 'HIRKA', price: 650 }]);
  await list('PERSONEL', { customerGroupId: other.id }, [{ variant: 'ATKI', price: 100 }]);
  await list('HERKES', {}, [{ variant: 'CORAP', price: 40 }]);

  member = (await prisma.customer.create({
    data: { tenantId, customerCode: `UYE-${run}`, firstName: 'Selin', lastName: 'Aydın', customerGroupId: groupId },
  })).id;
  otherMember = (await prisma.customer.create({
    data: { tenantId, customerCode: `PER-${run}`, firstName: 'Mert', lastName: 'Kaya', customerGroupId: other.id },
  })).id;
  loner = (await prisma.customer.create({ data: { tenantId, customerCode: `YOK-${run}`, firstName: 'Deniz', lastName: 'Ak' } })).id;
  const otherTenant = `plist-other-${run}`;
  await prisma.tenant.create({ data: { id: otherTenant, name: 'Komşu Mağaza', code: `PLIST-O-${run}` } });
  stranger = (await prisma.customer.create({
    data: { tenantId: otherTenant, customerCode: `KOMSU-${run}`, firstName: 'Can', lastName: 'Er'},
  })).id;
  sessionId = (await openRegisterSession(admin, registerId, 0)).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

// `register` null asks with no register at all.
const pricesFor = async (customerId: string | undefined, register: string | null = registerId) =>
  Object.fromEntries(
    (await getTillPrices(cashier, register ?? undefined, customerId, Object.values(sku))).map((p) => [
      Object.keys(sku).find((name) => sku[name] === p.variantId),
      p.unitPrice,
    ])
  );

describe('the customer group price list at the till', () => {
  const regular = {
    GOMLEK: 500, KEMER: 250, SAPKA: 300, CANTA: 800, ATKI: 200, CORAP: 50, CEKET: 1500, ETEK: 600, YELEK: 700, HIRKA: 900,
  };

  it('prices only what an active, current lira list of the customer\'s own group holds for the register\'s branch', async () => {
    expect(await pricesFor(undefined)).toEqual(regular);
    expect(await pricesFor(loner)).toEqual(regular);
    expect(await pricesFor(member)).toEqual({ ...regular, GOMLEK: 400, CEKET: 1200, YELEK: 550 });
    expect(await pricesFor(otherMember)).toEqual({ ...regular, ATKI: 100 });
  });

  it('applies no branch-bound list when no register names the branch', async () => {
    expect(await pricesFor(member, null)).toEqual({ ...regular, GOMLEK: 400, CEKET: 1200 });
  });

  it('prices a product scanned after the customer was selected', async () => {
    const [line] = await lookupPosProduct(cashier, `B-GOMLEK-${run}`, registerId, member);
    expect([line.unitPrice, line.regularPrice, line.priceListName]).toEqual([400, 500, 'Liste TOPTAN']);
    // The price-list resolve answer names the same price for this customer.
    expect((await resolveRetailPrice({ tenantId, variantId: sku.GOMLEK, customerId: member })).resolvedPrice).toBe(400);
  });

  it('sells at the list price to a cashier who may not change prices, and keeps the regular price on the line', async () => {
    const sale = await completeSale(cashier, {
      registerId,
      registerSessionId: sessionId,
      customerId: member,
      idempotencyKey: `list-${run}`,
      items: [
        { variantId: sku.GOMLEK, quantity: 2, unitPrice: 400 },
        { variantId: sku.YELEK, quantity: 1, unitPrice: 550 },
        { variantId: sku.HIRKA, quantity: 1, unitPrice: 900 },
      ],
      payments: [{ paymentType: 'CASH', amount: 2250 }] as any,
    });
    expect(Number(sale!.finalAmount)).toBe(2250);
    expect(Number(sale!.discount)).toBe(0);
    const line = (variantId: string) => sale!.items.find((i) => i.variantId === variantId)!;
    const prices = (variantId: string) => [Number(line(variantId).unitPrice), Number(line(variantId).originalUnitPrice)];
    expect(prices(sku.GOMLEK)).toEqual([400, 500]);
    expect(prices(sku.YELEK)).toEqual([550, 700]);
    expect(prices(sku.HIRKA)).toEqual([900, 900]);
  });

  it('decides the price itself: none sent gives the list price, the regular price sent is a refused change', async () => {
    const sell = (key: string, unitPrice: number | undefined, amount: number) =>
      completeSale(cashier, {
        registerId,
        registerSessionId: sessionId,
        customerId: member,
        idempotencyKey: `${key}-${run}`,
        items: [{ variantId: sku.GOMLEK, quantity: 1, unitPrice }],
        payments: [{ paymentType: 'CASH', amount }] as any,
      });

    const sale = await sell('no-price', undefined, 400);
    expect(Number(sale!.items[0].unitPrice)).toBe(400);
    await expect(sell('regular-price', 500, 500)).rejects.toThrow('Fiyat değiştirme yetkiniz yok! Standart fiyat: 400 ₺.');
  });

  // The new price route takes a customer id from the browser; price list items have no row level security.
  it('refuses a customer of another tenant', async () => {
    await expect(getTillPrices(cashier, registerId, stranger, [sku.GOMLEK])).rejects.toThrow('Müşteri bulunamadı.');
  });
});

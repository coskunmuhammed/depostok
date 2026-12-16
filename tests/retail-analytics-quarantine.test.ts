// Intent: the retail panel works out its sell-through rate and markdown suggestions from stock on sellable,
// non-quarantine shelves only. Damaged units on a quarantine shelf neither lower the sell-through rate nor earn a
// markdown suggestion.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { getMarkdownSuggestions, getRetailKpiMetrics } from '@/lib/services/retail-analytics-service';

const run = `${Date.now()}`;
const tenantId = `retail-quarantine-${run}`;
let auth: AuthContext;
let branchId: string;
let damagedOnly: string;
let soundAndDamaged: string;
let sellingWithDamaged: string;

// A quarantine shelf as the app stores one.
const QUARANTINE_SHELF = { locationPurpose: 'QUARANTINE', isQuarantine: true, isSellable: false };

async function warehouse(name: string, code: string, type: 'STORE' | 'MAIN_WAREHOUSE') {
  const wh = await prisma.warehouse.create({ data: { tenantId, branchId, name, code: `${code}-${run}`, type } });
  const shelf = (zone: string, flags = {}) =>
    prisma.location.create({
      data: { tenantId, warehouseId: wh.id, zone, aisle: '01', rack: '01', shelf: '01', code: `${zone}-01-01-01`, barcode: `${code}-${zone}-${run}`, ...flags },
    });
  return { id: wh.id, sale: await shelf('M'), quarantine: await shelf('K', QUARANTINE_SHELF) };
}

async function variant(name: string, sku: string) {
  const product = await prisma.product.create({ data: { tenantId, name, mainSku: `${sku}-${run}`, purchasePrice: 200, salePrice: 500, vatRate: 20 } });
  return (await prisma.productVariant.create({ data: { tenantId, productId: product.id, variantSku: `${sku}-${run}-M`, size: 'M', color: 'Bej' } })).id;
}

const put = (locationId: string, variantId: string, quantity: number) =>
  prisma.stockBalance.create({ data: { tenantId, locationId, variantId, quantity } });

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Liman Mağaza', code: `RETQ-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Liman A.Ş.' } });
  branchId = (await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } })).id;
  const user = await prisma.user.create({ data: { tenantId, email: `retq-${run}@didim.test`, name: 'Can Müdür', passwordHash: 'x' } });
  auth = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;

  const store = await warehouse('Liman Mağaza Deposu', 'RETQ-STORE', 'STORE');
  const main = await warehouse('Liman Ana Depo', 'RETQ-MAIN', 'MAIN_WAREHOUSE');

  damagedOnly = await variant('Keten Şort', 'RETQ-SRT');
  await put(store.quarantine.id, damagedOnly, 40);

  soundAndDamaged = await variant('Keten Ceket', 'RETQ-CKT');
  await put(store.sale.id, soundAndDamaged, 12);
  await put(main.quarantine.id, soundAndDamaged, 30);

  sellingWithDamaged = await variant('Keten Gömlek', 'RETQ-GML');
  await put(store.sale.id, sellingWithDamaged, 20);
  await put(store.quarantine.id, sellingWithDamaged, 30);

  // Four shirts sold at the till today. Lines cannot be added to a completed sale, so it is completed after them.
  const sale = await prisma.sale.create({
    data: {
      tenantId, branchId, warehouseId: store.id, userId: user.id, saleNumber: `SAL-${run}`, status: 'DRAFT',
      subtotal: 1666.67, vatAmount: 333.33, finalAmount: 2000,
    },
  });
  await prisma.saleItem.create({
    data: {
      tenantId, saleId: sale.id, variantId: sellingWithDamaged, sourceLocationId: store.sale.id,
      quantity: 4, unitPrice: 500, vatAmount: 333.33, lineTotal: 2000, costPriceSnapshot: 200,
    },
  });
  await prisma.sale.update({ where: { id: sale.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
});

afterAll(async () => {
  // A completed sale and its lines are kept by trigger; the fixture tenant is removed with those triggers off.
  await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" DISABLE TRIGGER trg_protect_completed_sale_mutation;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "SaleItem" DISABLE TRIGGER trg_protect_completed_sale_item_mutation;`);
  try {
    await prisma.tenant.delete({ where: { id: tenantId } });
  } finally {
    await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" ENABLE TRIGGER trg_protect_completed_sale_mutation;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "SaleItem" ENABLE TRIGGER trg_protect_completed_sale_item_mutation;`);
  }
  await prisma.$disconnect();
});

const suggestionFor = async (variantId: string) => (await getMarkdownSuggestions(auth)).find((s) => s.variantId === variantId);

describe('retail panel with damaged stock on quarantine shelves', () => {
  it('gives no markdown suggestion to an unsold variant whose only stock is damaged', async () => {
    expect(await suggestionFor(damagedOnly)).toBeUndefined();
  });

  it("bases a dead-stock suggestion on the variant's sale-shelf stock alone", async () => {
    expect(await suggestionFor(soundAndDamaged)).toMatchObject({ currentStock: 12, suggestedDiscountPercent: 30 });
  });

  it('does not let damaged units pull a selling variant under the 15% sell-through rule', async () => {
    // Its 20 sound units meet the rule's stock floor. 4 sold against them is 16.7%; with the 30 damaged ones it would be
    // 7.4% and earn a 20% markdown.
    expect(await suggestionFor(sellingWithDamaged)).toBeUndefined();
  });

  it('leaves damaged units out of the sell-through rate', async () => {
    const metrics = await getRetailKpiMetrics(auth);

    // 4 sold against the 32 units on sale shelves: 4 / (4 + 32).
    expect(metrics).toMatchObject({ unitsSold: 4, overallSellThroughPercent: 11.1 });
  });
});

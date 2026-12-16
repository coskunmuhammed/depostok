// Intent (the task's ask): the replenishment screen reads the store's and the main warehouse's available stock from
// sellable, non-quarantine shelves only. Damaged units on a quarantine shelf neither hide a store's shortage nor count
// as stock the main warehouse can send.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { calculateReplenishmentSuggestions } from '@/lib/services/replenishment-service';

const run = `${Date.now()}`;
const tenantId = `replenish-quarantine-${run}`;
let auth: AuthContext;
let branchId: string;
let damagedInStore: string;
let damagedInMain: string;
let damagedOnlyInMain: string;

// A quarantine shelf as the app stores one.
const QUARANTINE_SHELF = { locationPurpose: 'QUARANTINE', isQuarantine: true, isSellable: false };

async function warehouse(name: string, code: string, type: 'STORE' | 'MAIN_WAREHOUSE') {
  const wh = await prisma.warehouse.create({ data: { tenantId, branchId, name, code: `${code}-${run}`, type } });
  const shelf = (zone: string, flags = {}) =>
    prisma.location.create({
      data: { tenantId, warehouseId: wh.id, zone, aisle: '01', rack: '01', shelf: '01', code: `${zone}-01-01-01`, barcode: `${code}-${zone}-${run}`, ...flags },
    });
  return { sale: await shelf('M'), quarantine: await shelf('K', QUARANTINE_SHELF) };
}

async function variant(name: string, sku: string) {
  const product = await prisma.product.create({ data: { tenantId, name, mainSku: `${sku}-${run}`, purchasePrice: 300, salePrice: 750, vatRate: 20 } });
  return (await prisma.productVariant.create({ data: { tenantId, productId: product.id, variantSku: `${sku}-${run}-L`, size: 'L', color: 'Bej' } })).id;
}

const put = (locationId: string, variantId: string, quantity: number) =>
  prisma.stockBalance.create({ data: { tenantId, locationId, variantId, quantity } });

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Liman Mağaza', code: `REPLQ-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Liman A.Ş.' } });
  branchId = (await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } })).id;
  const user = await prisma.user.create({ data: { tenantId, email: `replq-${run}@didim.test`, name: 'Can Müdür', passwordHash: 'x' } });
  auth = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;

  const store = await warehouse('Liman Mağaza Deposu', 'REPLQ-STORE', 'STORE');
  const main = await warehouse('Liman Ana Depo', 'REPLQ-MAIN', 'MAIN_WAREHOUSE');

  // No replenishment policy, so the defaults apply: target 30, reorder point 10.
  damagedInStore = await variant('Keten Pantolon', 'REPLQ-PNT');
  await put(store.sale.id, damagedInStore, 4);
  await put(store.quarantine.id, damagedInStore, 40);
  await put(main.sale.id, damagedInStore, 30);

  damagedInMain = await variant('Keten Ceket', 'REPLQ-CKT');
  await put(store.sale.id, damagedInMain, 4);
  await put(main.sale.id, damagedInMain, 6);
  await put(main.quarantine.id, damagedInMain, 100);

  damagedOnlyInMain = await variant('Keten Gömlek', 'REPLQ-GML');
  await put(store.sale.id, damagedOnlyInMain, 2);
  await put(main.quarantine.id, damagedOnlyInMain, 50);
});

afterAll(async () => {
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.$disconnect();
});

const suggestionFor = async (variantId: string) =>
  (await calculateReplenishmentSuggestions(auth, branchId)).find((s) => s.variantId === variantId);

describe('replenishment suggestions with damaged stock on quarantine shelves', () => {
  it("count only the store's sale shelf, so 40 damaged units do not hide a shortage of 4", async () => {
    const suggestion = await suggestionFor(damagedInStore);

    expect(suggestion).toMatchObject({ storeAvailableStock: 4, status: 'REPLENISHMENT_NEEDED' });
  });

  it("offer only the main warehouse's sale-shelf stock for transfer, never its damaged units", async () => {
    // 26 short of the target of 30, capped by the 6 sound units in the main warehouse.
    expect(await suggestionFor(damagedInMain)).toMatchObject({ warehouseAvailableStock: 6, suggestedTransferQty: 6 });
    // Its main-warehouse stock is all damaged, so there is nothing to send.
    expect(await suggestionFor(damagedOnlyInMain)).toMatchObject({
      storeAvailableStock: 2,
      warehouseAvailableStock: 0,
      suggestedTransferQty: 0,
      status: 'WAREHOUSE_DEFICIT',
    });
  });
});

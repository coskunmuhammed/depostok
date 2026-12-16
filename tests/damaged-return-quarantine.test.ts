// Intent (bug fix): a return marked damaged, taken in a store whose warehouse has no quarantine location,
// put the goods back on the sellable shelf with no warning, where the till would sell them again. Such a
// return is refused with an error that says why, and nothing of it is written.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { openRegisterSession } from '@/lib/services/register-service';
import { completeSale } from '@/lib/services/pos-service';
import { previewSalesReturn, processSalesReturn } from '@/lib/services/sales-return-service';

const run = `${Date.now()}`;
const tenantId = `damaged-${run}`;
let auth: AuthContext;
let registerId: string;
let sessionId: string;
let variantId: string;
let sellableId: string;

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Çarşı Mağaza', code: `DAMAGED-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Çarşı A.Ş.' } });
  const branch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  // The store warehouse has only its sales floor shelf, as the seed's store warehouse does.
  const warehouse = await prisma.warehouse.create({
    data: { tenantId, branchId: branch.id, name: 'Çarşı Mağaza Deposu', code: `DMG-WH-${run}`, type: 'STORE' },
  });
  sellableId = (await prisma.location.create({
    data: { tenantId, warehouseId: warehouse.id, zone: 'M', aisle: '01', rack: '01', shelf: '01', code: 'M-01', barcode: `DMG-LOC-${run}` },
  })).id;
  registerId = (await prisma.cashRegister.create({
    data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: sellableId, code: 'KASA-1', name: 'Kasa 1' },
  })).id;
  const product = await prisma.product.create({
    data: { tenantId, name: 'Keten Pantolon', mainSku: `DMG-${run}`, purchasePrice: 300, salePrice: 750, vatRate: 20 },
  });
  variantId = (await prisma.productVariant.create({ data: { tenantId, productId: product.id, variantSku: `DMG-${run}-L`, size: 'L', color: 'Bej' } })).id;
  await prisma.stockBalance.create({ data: { tenantId, locationId: sellableId, variantId, quantity: 20 } });
  const user = await prisma.user.create({ data: { tenantId, email: `damaged-${run}@didim.test`, name: 'Can Müdür', passwordHash: 'x' } });
  auth = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;
  sessionId = (await openRegisterSession(auth, registerId, 500)).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('a damaged return in a warehouse with no quarantine location', () => {
  it('is refused before and when it is taken, and leaves stock, sale and returns as they were', async () => {
    const sale = (await completeSale(auth, {
      registerId,
      registerSessionId: sessionId,
      idempotencyKey: `damaged-sale-${run}`,
      items: [{ variantId, quantity: 2, sourceLocationId: sellableId }],
      payments: [{ paymentType: 'CASH', amount: 1500 }],
    }))!;
    const saleItemId = sale.items[0].id;
    const refusal = /«Çarşı Mağaza Deposu» deposunda karantina lokasyonu yok/;

    await expect(
      previewSalesReturn(auth, { saleId: sale.id, items: [{ saleItemId, variantId, quantity: 1, isDamaged: true }] })
    ).rejects.toThrow(refusal);
    // A return with a sound piece beside the damaged one is refused whole, so neither piece is written.
    await expect(
      processSalesReturn(auth, {
        saleId: sale.id,
        registerId,
        items: [
          { saleItemId, variantId, quantity: 1, isDamaged: false },
          { saleItemId, variantId, quantity: 1, isDamaged: true },
        ],
      })
    ).rejects.toThrow(refusal);

    // 20 on the shelf, 2 sold.
    const shelf = await prisma.stockBalance.findUniqueOrThrow({ where: { locationId_variantId: { locationId: sellableId, variantId } } });
    expect(shelf.quantity).toBe(18);
    expect(await prisma.salesReturn.count({ where: { saleId: sale.id } })).toBe(0);
    expect((await prisma.sale.findUniqueOrThrow({ where: { id: sale.id } })).status).toBe('COMPLETED');
  });
});

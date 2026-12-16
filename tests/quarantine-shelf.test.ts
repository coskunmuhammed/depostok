// Intent (the task's ask): a store adds a quarantine shelf to a warehouse from the shelf section of Settings,
// and damaged returns and goods receipts in that warehouse use it. A quarantine shelf is never sellable stock.
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createShelfLocation } from '@/lib/services/location-service';
import { createRegister, openRegisterSession } from '@/lib/services/register-service';
import { completeSale } from '@/lib/services/pos-service';
import { processSalesReturn } from '@/lib/services/sales-return-service';
import { createGoodsReceipt, completeGoodsReceipt } from '@/lib/services/goods-receipt-service';

const run = `${Date.now()}`;
const tenantId = `quarantine-${run}`;
let auth: AuthContext;
let branchId: string;
let variantId: string;

async function warehouse(name: string, code: string) {
  return prisma.warehouse.create({ data: { tenantId, branchId, name, code: `${code}-${run}`, type: 'STORE' } });
}

// A shelf added through the shelf section's service, as the Settings form sends it.
function shelf(warehouseId: string, zone: string, purpose?: 'GENERAL' | 'QUARANTINE') {
  return createShelfLocation({ tenantId, userId: auth.userId, warehouseId, zone, aisle: '01', rack: '01', shelf: '01', purpose });
}

const onShelf = async (locationId: string) =>
  (await prisma.stockBalance.findUnique({ where: { locationId_variantId: { locationId, variantId } } }))?.quantity ?? 0;

beforeAll(async () => {
  await prisma.tenant.create({ data: { id: tenantId, name: 'Liman Mağaza', code: `QUARANTINE-${run}` } });
  const company = await prisma.company.create({ data: { tenantId, name: 'Liman A.Ş.' } });
  branchId = (await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } })).id;
  const product = await prisma.product.create({
    data: { tenantId, name: 'Keten Pantolon', mainSku: `QRN-${run}`, purchasePrice: 300, salePrice: 750, vatRate: 20 },
  });
  variantId = (await prisma.productVariant.create({ data: { tenantId, productId: product.id, variantSku: `QRN-${run}-L`, size: 'L', color: 'Bej' } })).id;
  const user = await prisma.user.create({ data: { tenantId, email: `quarantine-${run}@didim.test`, name: 'Can Müdür', passwordHash: 'x' } });
  auth = { userId: user.id, tenantId, email: user.email, roles: ['ADMIN'], permissions: [] } as unknown as AuthContext;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('a quarantine shelf added from Settings', () => {
  it('is not sellable, and a damaged return in its warehouse goes onto it while the sound piece goes back on sale', async () => {
    const store = await warehouse('Liman Mağaza Deposu', 'QRN-STORE');
    const sale = await shelf(store.id, 'M');
    const quarantine = await shelf(store.id, 'K', 'QUARANTINE');
    expect(sale).toMatchObject({ isSellable: true, isQuarantine: false, locationPurpose: 'GENERAL' });
    expect(quarantine).toMatchObject({ isSellable: false, isQuarantine: true, locationPurpose: 'QUARANTINE' });

    await prisma.stockBalance.create({ data: { tenantId, locationId: sale.id, variantId, quantity: 20 } });
    // Register codes here sort after the `K-` register of fiscal-device.test.ts, whose device list reads every
    // store's registers on the owner connection and takes the first by code.
    const register = await createRegister(auth, { branchId, warehouseId: store.id, defaultLocationId: sale.id, code: `QRN-${run}`, name: 'Kasa 1' });
    const session = await openRegisterSession(auth, register.id, 500);
    const sold = (await completeSale(auth, {
      registerId: register.id,
      registerSessionId: session.id,
      idempotencyKey: `quarantine-sale-${run}`,
      items: [{ variantId, quantity: 2, sourceLocationId: sale.id }],
      payments: [{ paymentType: 'CASH', amount: 1500 }],
    }))!;
    const saleItemId = sold.items[0].id;

    await processSalesReturn(auth, {
      saleId: sold.id,
      registerId: register.id,
      items: [
        { saleItemId, variantId, quantity: 1, isDamaged: false },
        { saleItemId, variantId, quantity: 1, isDamaged: true },
      ],
    });

    // 20 on the shelf, 2 sold, the sound one back.
    expect(await onShelf(sale.id)).toBe(19);
    expect(await onShelf(quarantine.id)).toBe(1);
  });

  it('takes the damaged units of a receipt completed without a chosen quarantine shelf, as the handheld sends it', async () => {
    const depot = await warehouse('Liman Ana Depo', 'QRN-MAIN');
    // The quarantine shelf is the warehouse's first shelf, so a receipt line with no shelf must still skip it.
    const quarantine = await shelf(depot.id, 'K', 'QUARANTINE');
    const sale = await shelf(depot.id, 'A');
    await prisma.location.update({ where: { id: sale.id }, data: { createdAt: new Date(quarantine.createdAt.getTime() + 1000) } });
    const supplier = await prisma.supplier.create({ data: { tenantId, company: 'Ege Dokuma' } });

    const receipt = await createGoodsReceipt(tenantId, auth.userId, {
      supplierId: supplier.id,
      warehouseId: depot.id,
      deliveryNoteNumber: `IRS-${run}`,
      items: [{ variantId, deliveredQuantity: 5, acceptedQuantity: 4, damagedAcceptedQuantity: 1, unitCostSnapshot: 300 }],
    });
    await completeGoodsReceipt(tenantId, auth.userId, { receiptId: receipt.id, idempotencyKey: `quarantine-grn-${run}` });

    expect(await onShelf(sale.id)).toBe(4);
    expect(await onShelf(quarantine.id)).toBe(1);
  });

  // Review finding: a warehouse whose only shelf is its quarantine shelf was refused a damaged-only receipt.
  it('takes a damaged-only receipt in a warehouse whose only shelf is the quarantine shelf', async () => {
    const depot = await warehouse('Liman Hasar Deposu', 'QRN-HASAR');
    const quarantine = await shelf(depot.id, 'K', 'QUARANTINE');
    const supplier = await prisma.supplier.create({ data: { tenantId, company: 'Ege Dokuma' } });

    const receipt = await createGoodsReceipt(tenantId, auth.userId, {
      supplierId: supplier.id,
      warehouseId: depot.id,
      deliveryNoteNumber: `IRS-H-${run}`,
      items: [{ variantId, deliveredQuantity: 3, acceptedQuantity: 0, damagedAcceptedQuantity: 3, unitCostSnapshot: 300 }],
    });
    await completeGoodsReceipt(tenantId, auth.userId, { receiptId: receipt.id, idempotencyKey: `quarantine-grn-h-${run}` });

    expect(await onShelf(quarantine.id)).toBe(3);
  });

  it('cannot be the shelf a register sells from', async () => {
    const store = await warehouse('Çarşı Mağaza Deposu', 'QRN-CARSI');
    const quarantine = await shelf(store.id, 'K', 'QUARANTINE');

    await expect(
      createRegister(auth, { branchId, warehouseId: store.id, defaultLocationId: quarantine.id, code: `QRN-Q-${run}`, name: 'Kasa 2' })
    ).rejects.toThrow("'K-01-01-01' karantina rafıdır; kasanın satış rafı satılabilir bir raf olmalıdır.");
    expect(await prisma.cashRegister.count({ where: { tenantId, code: `QRN-Q-${run}` } })).toBe(0);
  });
});

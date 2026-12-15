// Intent: when a transfer or count draft is finalized, every row of a product scanned on more than one shelf
// reaches the stock movement with its quantity added up; before this, only the product's last row was booked.
import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, DraftType, MovementType } from '@prisma/client';
import { finalizeOperationDraft } from '../src/lib/services/draft-finalize-service';
import { createOperationDraft, addScanEventToDraft } from '../src/lib/services/draft-service';
import { executeStockMovement } from '../src/lib/services/ledger-service';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';

const superuserPrisma = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const run = Date.now();

describe('Finalizing a transfer or count draft', () => {
  let tenantId: string;
  let userId: string;
  let shelfA: string;
  let shelfB: string;
  let shelfC: string;
  let productCount = 0;

  beforeAll(async () => {
    tenantId = (await superuserPrisma.tenant.create({ data: { name: 'Transfer Draft Tenant', code: `TRF-DRAFT-${run}` } })).id;
    userId = (
      await superuserPrisma.user.create({
        data: { tenantId, name: 'Transfer Draft User', email: `transfer_draft_${run}@test.com`, passwordHash: 'hash' },
      })
    ).id;
    const company = await superuserPrisma.company.create({ data: { tenantId, name: 'Transfer Draft Company' } });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Transfer Draft Branch', code: `TRF-BR-${run}` },
    });
    const warehouse = await createWarehouse({ tenantId, userId, branchId: branch.id, name: 'Transfer Draft Depot', code: `TRF-WH-${run}` });
    const shelf = async (zone: string) =>
      (await createShelfLocation({ tenantId, userId, warehouseId: warehouse.id, zone, aisle: '01', rack: '01', shelf: '01' })).id;
    shelfA = await shelf('A');
    shelfB = await shelf('B');
    shelfC = await shelf('C');
  });

  afterAll(async () => {
    if (tenantId) {
      // Completed movements and audit rows are immutable by trigger; the fixture tenant is removed with them off.
      for (const table of ['StockMovement', 'StockMovementItem', 'AuditLog']) {
        await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER ALL;`);
      }
      await superuserPrisma.stockMovementItem.deleteMany({ where: { tenantId } });
      await superuserPrisma.stockMovement.deleteMany({ where: { tenantId } });
      await superuserPrisma.tenant.delete({ where: { id: tenantId } });
      for (const table of ['StockMovement', 'StockMovementItem', 'AuditLog']) {
        await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER ALL;`);
      }
    }
    await superuserPrisma.$disconnect();
  });

  /** A product of its own per test, so each test reads only the balances it made. */
  async function newVariant() {
    productCount += 1;
    const product = await createProduct({
      tenantId,
      userId,
      name: `Keten Gömlek ${productCount}`,
      mainSku: `TRF-${run}-${productCount}`,
      purchasePrice: 200,
      salePrice: 500,
    });
    const [variant] = await generateProductVariants({ tenantId, userId, productId: product.id, sizes: ['M'], colors: ['Beyaz'] });
    const barcode = await superuserPrisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } });
    return { variantId: variant.id, barcode: barcode.code };
  }

  async function stockOnHand(variantId: string, locationId: string, quantity: number) {
    await executeStockMovement({
      tenantId,
      userId,
      type: MovementType.MAL_KABUL,
      idempotencyKey: `TRF-OPENING-${variantId}-${locationId}`,
      items: [{ variantId, targetLocationId: locationId, quantity }],
    });
  }

  /** A draft with one scan per entry of `scans`, each on the shelf it names. */
  async function scannedDraft(type: DraftType, barcode: string, scans: string[]) {
    const draft = await createOperationDraft({ tenantId, userId, type });
    for (const locationId of scans) {
      await addScanEventToDraft({ tenantId, userId, draftId: draft.id, barcode, locationId });
    }
    return draft;
  }

  async function balances(variantId: string) {
    const rows = await superuserPrisma.stockBalance.findMany({ where: { variantId } });
    return Object.fromEntries(rows.map((r) => [r.locationId, r.quantity]));
  }

  async function lines(movementId: string) {
    const rows = await superuserPrisma.stockMovementItem.findMany({ where: { movementId } });
    return rows
      .map((l) => ({ source: l.sourceLocationId, target: l.targetLocationId, quantity: l.quantity }))
      .sort((a, b) => a.quantity - b.quantity);
  }

  it('moves every piece scanned on two shelves from the picked source shelf to the picked target shelf', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 10);
    const draft = await scannedDraft(DraftType.TRANSFER, barcode, [shelfA, shelfA, shelfC, shelfC, shelfC]);

    const movement = await finalizeOperationDraft({ tenantId, userId, draftId: draft.id, sourceLocationId: shelfA, targetLocationId: shelfB });

    expect(await balances(variantId)).toEqual({ [shelfA]: 5, [shelfB]: 5 });
    expect(movement.type).toBe(MovementType.INTER_LOCATION_TRANSFER);
    expect(await lines(movement.id)).toEqual([{ source: shelfA, target: shelfB, quantity: 5 }]);
  });

  it('moves each scanned shelf its own pieces to the picked target shelf when no source shelf is picked', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 4);
    await stockOnHand(variantId, shelfC, 4);
    const draft = await scannedDraft(DraftType.TRANSFER, barcode, [shelfA, shelfA, shelfC, shelfC, shelfC]);

    const movement = await finalizeOperationDraft({ tenantId, userId, draftId: draft.id, targetLocationId: shelfB });

    expect(await balances(variantId)).toEqual({ [shelfA]: 2, [shelfB]: 5, [shelfC]: 1 });
    expect(await lines(movement.id)).toEqual([
      { source: shelfA, target: shelfB, quantity: 2 },
      { source: shelfC, target: shelfB, quantity: 3 },
    ]);
  });

  it('refuses the transfer when the added-up pieces exceed the source shelf, changes no stock and leaves the draft open', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 4);
    const draft = await scannedDraft(DraftType.TRANSFER, barcode, [shelfA, shelfA, shelfC, shelfC, shelfC]);

    await expect(
      finalizeOperationDraft({ tenantId, userId, draftId: draft.id, sourceLocationId: shelfA, targetLocationId: shelfB })
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK', message: 'Yetersiz stok! Mevcut kullanılabilir: 4, Talep edilen: 5.' });

    expect(await balances(variantId)).toEqual({ [shelfA]: 4 });
    expect((await superuserPrisma.operationDraft.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe('LOCAL_DRAFT');
    expect(await superuserPrisma.stockMovement.count({ where: { tenantId, documentNo: draft.draftNumber } })).toBe(0);
  });

  it('records the pieces of every scanned shelf in a count draft and leaves the stock as it was', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 5);
    await stockOnHand(variantId, shelfC, 5);
    const draft = await scannedDraft(DraftType.COUNT, barcode, [shelfA, shelfA, shelfC, shelfC, shelfC]);

    const movement = await finalizeOperationDraft({ tenantId, userId, draftId: draft.id });

    expect(movement.type).toBe(MovementType.SAYIM_DUZELTME);
    expect((await lines(movement.id)).map((l) => ({ shelf: l.target, quantity: l.quantity }))).toEqual([
      { shelf: shelfA, quantity: 2 },
      { shelf: shelfC, quantity: 3 },
    ]);
    expect(await balances(variantId)).toEqual({ [shelfA]: 5, [shelfC]: 5 });
  });
});

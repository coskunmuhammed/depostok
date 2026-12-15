// Intent: a finalized goods-receipt draft adds every scanned piece to its target shelf (the shelf picked
// when sending it, or else the shelf the piece was scanned on) and takes nothing off any shelf.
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

describe('Finalizing a goods-receipt draft', () => {
  let tenantId: string;
  let userId: string;
  let shelfA: string;
  let shelfB: string;
  let shelfC: string;
  let productCount = 0;

  beforeAll(async () => {
    tenantId = (await superuserPrisma.tenant.create({ data: { name: 'Receipt Draft Tenant', code: `RCPT-DRAFT-${run}` } })).id;
    userId = (
      await superuserPrisma.user.create({
        data: { tenantId, name: 'Receipt Draft User', email: `receipt_draft_${run}@test.com`, passwordHash: 'hash' },
      })
    ).id;
    const company = await superuserPrisma.company.create({ data: { tenantId, name: 'Receipt Draft Company' } });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Receipt Draft Branch', code: `RCPT-BR-${run}` },
    });
    const warehouse = await createWarehouse({ tenantId, userId, branchId: branch.id, name: 'Receipt Draft Depot', code: `RCPT-WH-${run}` });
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
      mainSku: `RCPT-${run}-${productCount}`,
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
      idempotencyKey: `RCPT-OPENING-${variantId}-${locationId}`,
      items: [{ variantId, targetLocationId: locationId, quantity }],
    });
  }

  /** A receipt draft with one scan per entry of `scans`, each on the shelf it names. */
  async function receiptDraft(barcode: string, scans: Array<string | undefined>) {
    const draft = await createOperationDraft({ tenantId, userId, type: DraftType.RECEIPT });
    for (const locationId of scans) {
      await addScanEventToDraft({ tenantId, userId, draftId: draft.id, barcode, locationId });
    }
    return draft;
  }

  async function balances(variantId: string) {
    const rows = await superuserPrisma.stockBalance.findMany({ where: { variantId } });
    return Object.fromEntries(rows.map((r) => [r.locationId, r.quantity]));
  }

  it('adds the pieces to the shelf they were scanned on when no target shelf is picked', async () => {
    const { variantId, barcode } = await newVariant();
    const draft = await receiptDraft(barcode, [shelfA, shelfA, shelfA, shelfC]);

    const movement = await finalizeOperationDraft({ tenantId, userId, draftId: draft.id });

    expect(await balances(variantId)).toEqual({ [shelfA]: 3, [shelfC]: 1 });
    expect(movement.type).toBe(MovementType.MAL_KABUL);
    const lines = await superuserPrisma.stockMovementItem.findMany({ where: { movementId: movement.id } });
    expect(lines.map((l) => ({ source: l.sourceLocationId, target: l.targetLocationId, quantity: l.quantity }))).toEqual(
      expect.arrayContaining([
        { source: null, target: shelfA, quantity: 3 },
        { source: null, target: shelfC, quantity: 1 },
      ])
    );
    expect(lines).toHaveLength(2);
    expect((await superuserPrisma.operationDraft.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe('SYNCED');
  });

  it('adds the pieces to the picked target shelf and leaves the scanned shelf as it was', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 5);
    const draft = await receiptDraft(barcode, [shelfA, shelfA]);

    await finalizeOperationDraft({ tenantId, userId, draftId: draft.id, targetLocationId: shelfB });

    expect(await balances(variantId)).toEqual({ [shelfA]: 5, [shelfB]: 2 });
  });

  it('adds up one product scanned on two shelves into the picked target shelf', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 4);
    await stockOnHand(variantId, shelfC, 4);
    const draft = await receiptDraft(barcode, [shelfA, shelfA, shelfC, shelfC, shelfC]);

    await finalizeOperationDraft({ tenantId, userId, draftId: draft.id, targetLocationId: shelfB });

    expect(await balances(variantId)).toEqual({ [shelfA]: 4, [shelfB]: 5, [shelfC]: 4 });
  });

  it('refuses a source shelf, changes no stock and leaves the draft open', async () => {
    const { variantId, barcode } = await newVariant();
    await stockOnHand(variantId, shelfA, 5);
    const draft = await receiptDraft(barcode, [undefined, undefined]);

    await expect(
      finalizeOperationDraft({ tenantId, userId, draftId: draft.id, sourceLocationId: shelfA, targetLocationId: shelfB })
    ).rejects.toMatchObject({ code: 'INVALID_SOURCE_LOCATION', statusCode: 400 });

    expect(await balances(variantId)).toEqual({ [shelfA]: 5 });
    expect((await superuserPrisma.operationDraft.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe('LOCAL_DRAFT');
    expect(await superuserPrisma.stockMovement.count({ where: { tenantId, documentNo: draft.draftNumber } })).toBe(0);
  });
});

// Intent: undoing a draft's last scan takes the piece off the draft line of the shelf that scan was made
// on. Bug fixed here: undo took it off the product's first line, whatever shelf the last scan was on,
// so a goods-receipt or transfer draft sent the piece to or from the wrong shelf.
import './support/owner-connection';
import { requireEnv } from './support/env';
import { readFileSync } from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, DraftType } from '@prisma/client';
import { createOperationDraft, addScanEventToDraft, undoLastScanEvent } from '../src/lib/services/draft-service';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';

const superuserPrisma = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const backfill = readFileSync(
  path.join(__dirname, '../prisma/migrations/20261215140100_scan_event_shelf_backfill/migration.sql'),
  'utf8'
);
const run = Date.now();
const NO_SHELF = 'no shelf';

describe('Undoing the last scan of a draft', () => {
  let tenantId: string;
  let userId: string;
  let shelfA: string;
  let shelfC: string;
  let productCount = 0;

  beforeAll(async () => {
    tenantId = (await superuserPrisma.tenant.create({ data: { name: 'Undo Scan Tenant', code: `UNDO-SCAN-${run}` } })).id;
    userId = (
      await superuserPrisma.user.create({
        data: { tenantId, name: 'Undo Scan User', email: `undo_scan_${run}@test.com`, passwordHash: 'hash' },
      })
    ).id;
    const company = await superuserPrisma.company.create({ data: { tenantId, name: 'Undo Scan Company' } });
    const branch = await superuserPrisma.branch.create({
      data: { tenantId, companyId: company.id, name: 'Undo Scan Branch', code: `UNDO-BR-${run}` },
    });
    const warehouse = await createWarehouse({ tenantId, userId, branchId: branch.id, name: 'Undo Scan Depot', code: `UNDO-WH-${run}` });
    const shelf = async (zone: string) =>
      (await createShelfLocation({ tenantId, userId, warehouseId: warehouse.id, zone, aisle: '01', rack: '01', shelf: '01' })).id;
    shelfA = await shelf('A');
    shelfC = await shelf('C');
  });

  afterAll(async () => {
    if (tenantId) {
      // Audit rows are immutable by trigger; the fixture tenant is removed with it off.
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER trg_protect_audit_log_mutation;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER trg_protect_audit_log_mutation;`);
    }
    await superuserPrisma.$disconnect();
  });

  async function newBarcode() {
    productCount += 1;
    const product = await createProduct({
      tenantId,
      userId,
      name: `Keten Pantolon ${productCount}`,
      mainSku: `UNDO-${run}-${productCount}`,
      purchasePrice: 300,
      salePrice: 700,
    });
    const [variant] = await generateProductVariants({ tenantId, userId, productId: product.id, sizes: ['L'], colors: ['Bej'] });
    return (await superuserPrisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } })).code;
  }

  /** A draft with one scan per entry of `scans`, each on the shelf it names (undefined: no shelf sent). */
  async function scannedDraft(type: DraftType, barcode: string, scans: Array<string | undefined>) {
    const draft = await createOperationDraft({ tenantId, userId, type });
    for (const locationId of scans) {
      await addScanEventToDraft({ tenantId, userId, draftId: draft.id, barcode, locationId });
    }
    return draft;
  }

  async function lines(draftId: string) {
    const rows = await superuserPrisma.operationDraftItem.findMany({ where: { draftId } });
    return Object.fromEntries(rows.map((r) => [r.locationId ?? NO_SHELF, r.quantity]));
  }

  /** Scans as they were stored before scans recorded their shelf: the same rows, with no shelf on the scan. */
  async function asScannedBeforeShelvesWereRecorded(draftId: string) {
    await superuserPrisma.draftScanEvent.updateMany({ where: { draftId }, data: { locationId: null } });
  }

  it('takes each piece off the shelf its scan was made on', async () => {
    const barcode = await newBarcode();
    const draft = await scannedDraft(DraftType.RECEIPT, barcode, [shelfA, shelfA, shelfC, shelfA]);
    expect(await lines(draft.id)).toEqual({ [shelfA]: 3, [shelfC]: 1 });

    await undoLastScanEvent(tenantId, userId, draft.id);
    expect(await lines(draft.id)).toEqual({ [shelfA]: 2, [shelfC]: 1 });

    const undone = await undoLastScanEvent(tenantId, userId, draft.id);
    expect(undone.locationId).toBe(shelfC);
    expect(undone.isReversed).toBe(true);
    expect(await lines(draft.id)).toEqual({ [shelfA]: 2 });
  });

  it('takes a piece scanned without a shelf off the line without a shelf', async () => {
    const barcode = await newBarcode();
    // Not a count draft: a count draft is opened on one shelf and every scan in it takes that shelf.
    const draft = await scannedDraft(DraftType.RECEIPT, barcode, [shelfA, undefined, undefined]);
    expect(await lines(draft.id)).toEqual({ [shelfA]: 1, [NO_SHELF]: 2 });

    await undoLastScanEvent(tenantId, userId, draft.id);
    expect(await lines(draft.id)).toEqual({ [shelfA]: 1, [NO_SHELF]: 1 });
  });

  it('gives a scan made before the update the shelf of its product\'s only line', async () => {
    const barcode = await newBarcode();
    const draft = await scannedDraft(DraftType.RECEIPT, barcode, [shelfC, shelfC]);
    await asScannedBeforeShelvesWereRecorded(draft.id);

    await superuserPrisma.$executeRawUnsafe(backfill);

    const scans = await superuserPrisma.draftScanEvent.findMany({ where: { draftId: draft.id } });
    expect(scans.map((s) => s.locationId)).toEqual([shelfC, shelfC]);
    await undoLastScanEvent(tenantId, userId, draft.id);
    expect(await lines(draft.id)).toEqual({ [shelfC]: 1 });
  });

  it('refuses to undo a scan made before the update when its product is on two shelves', async () => {
    const barcode = await newBarcode();
    const draft = await scannedDraft(DraftType.TRANSFER, barcode, [shelfA, shelfC]);
    await asScannedBeforeShelvesWereRecorded(draft.id);

    await superuserPrisma.$executeRawUnsafe(backfill);

    await expect(undoLastScanEvent(tenantId, userId, draft.id)).rejects.toThrow(
      'Son okutmanın hangi rafta yapıldığı bilinmiyor, geri alınamadı. Taslağı silip yeniden okutun.'
    );
    expect(await lines(draft.id)).toEqual({ [shelfA]: 1, [shelfC]: 1 });
    const scans = await superuserPrisma.draftScanEvent.findMany({ where: { draftId: draft.id } });
    expect(scans.map((s) => ({ locationId: s.locationId, isReversed: s.isReversed }))).toEqual([
      { locationId: null, isReversed: false },
      { locationId: null, isReversed: false },
    ]);
  });
});

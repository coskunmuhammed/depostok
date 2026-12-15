// Intent: a shelf transfer made on the handheld terminal books a real stock movement, and count scans
// made on it are recorded into a count session. Before, the transfer request was refused as invalid
// and saved count scans reached no session, so stock never changed while the screen said it had.
import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, MovementType, CountStatus, DraftStatus, DraftType } from '@prisma/client';
import { executeStockMovement } from '../src/lib/services/ledger-service';
import { startCountSession, completeCountSession, approveCountSession } from '../src/lib/services/count-session-service';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';
import { createOperationDraft, addScanEventToDraft } from '../src/lib/services/draft-service';
import { recordCountDraft } from '../src/lib/services/count-draft-service';
import { transferBetweenShelves } from '../src/lib/services/mobile-transfer-service';

const superuserPrisma = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const run = Date.now().toString(36).toUpperCase();

let tenantId: string;
let userId: string;
let branchId: string;
let sequence = 0;

beforeAll(async () => {
  const tenant = await superuserPrisma.tenant.create({ data: { name: 'El Terminali Mağazası', code: `HT-${run}` } });
  tenantId = tenant.id;
  const user = await superuserPrisma.user.create({
    data: { tenantId, name: 'Selin Kaya', email: `selin-${run.toLowerCase()}@example.com`, passwordHash: 'hash' },
  });
  userId = user.id;
  const company = await superuserPrisma.company.create({ data: { tenantId, name: 'Didim Kıyı Tekstil' } });
  const branch = await superuserPrisma.branch.create({
    data: { tenantId, companyId: company.id, name: 'Didim Merkez', code: `HT-BR-${run}` },
  });
  branchId = branch.id;
});

afterAll(async () => {
  if (tenantId) {
    for (const table of ['StockMovement', 'StockMovementItem', 'AuditLog']) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER ALL;`);
    }
    await superuserPrisma.$executeRawUnsafe(`DELETE FROM "StockMovementItem" WHERE "tenantId" = '${tenantId}';`);
    await superuserPrisma.$executeRawUnsafe(`DELETE FROM "StockMovement" WHERE "tenantId" = '${tenantId}';`);
    await superuserPrisma.tenant.delete({ where: { id: tenantId } });
    for (const table of ['StockMovement', 'StockMovementItem', 'AuditLog']) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER ALL;`);
    }
  }
  await superuserPrisma.$disconnect();
});

/** A warehouse of the given kind with the given shelves, e.g. 'A-01-01-01'. */
async function makeWarehouse(type: 'MAIN_WAREHOUSE' | 'STORE', name: string, shelves: string[]) {
  sequence += 1;
  const warehouse = await createWarehouse({ tenantId, userId, branchId, type, name, code: `HT-${run}-${sequence}` });
  const locations = [];
  for (const code of shelves) {
    const [zone, aisle, rack, shelf] = code.split('-');
    locations.push(await createShelfLocation({ tenantId, userId, warehouseId: warehouse.id, zone, aisle, rack, shelf }));
  }
  return { warehouse, locations };
}

/** One product in two sizes, each with the barcode the app generated for it. */
async function makeProduct(name: string) {
  sequence += 1;
  const product = await createProduct({
    tenantId, userId, name, mainSku: `HT-${run}-${sequence}`, purchasePrice: 180, salePrice: 450,
  });
  const variants = await generateProductVariants({ tenantId, userId, productId: product.id, sizes: ['S', 'M'], colors: ['Beyaz'] });
  return Promise.all(
    variants.map(async (variant) => ({
      ...variant,
      barcode: (await superuserPrisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } })).code,
    }))
  );
}

async function receive(warehouseId: string, locationId: string, variantId: string, quantity: number) {
  sequence += 1;
  await executeStockMovement({
    tenantId, userId, type: MovementType.MAL_KABUL, targetWarehouseId: warehouseId,
    idempotencyKey: `HT-RECEIVE-${run}-${sequence}`,
    items: [{ variantId, targetLocationId: locationId, quantity }],
  });
}

const stockAt = async (locationId: string, variantId: string) =>
  (await superuserPrisma.stockBalance.findUnique({ where: { locationId_variantId: { locationId, variantId } } }))?.quantity ?? 0;

async function scanShelf(countSessionId: string, shelf: string, barcodes: string[]) {
  const draft = await createOperationDraft({ tenantId, userId, type: DraftType.COUNT, countSessionId, shelf });
  for (const barcode of barcodes) await addScanEventToDraft({ tenantId, userId, draftId: draft.id, barcode });
  return draft;
}

describe('handheld shelf transfer', () => {
  it('moves stock from a depot shelf to a store shelf as a depot-to-store movement', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['A-01-01-01']);
    const store = await makeWarehouse('STORE', 'Mağaza', ['M-01-01-01']);
    const [shirt] = await makeProduct('Keten Gömlek');
    await receive(depot.warehouse.id, depot.locations[0].id, shirt.id, 10);

    const result = await transferBetweenShelves({
      tenantId, userId, barcode: shirt.barcode, quantity: 3,
      sourceShelf: depot.locations[0].barcode!, targetShelf: 'm-01-01-01', idempotencyKey: `trf-${run}-1`,
    });

    expect(result.type).toBe('DEPO_TO_MAGAZA');
    expect(await stockAt(depot.locations[0].id, shirt.id)).toBe(7);
    expect(await stockAt(store.locations[0].id, shirt.id)).toBe(3);
    const movement = await superuserPrisma.stockMovement.findFirstOrThrow({ where: { tenantId, movementNumber: result.movementNumber } });
    expect(movement.sourceWarehouseId).toBe(depot.warehouse.id);
    expect(movement.targetWarehouseId).toBe(store.warehouse.id);
  });

  it('books a resent transfer once', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['B-01-01-01', 'B-01-01-02']);
    const [shirt] = await makeProduct('Pamuk Tişört');
    await receive(depot.warehouse.id, depot.locations[0].id, shirt.id, 10);
    const transfer = () =>
      transferBetweenShelves({
        tenantId, userId, barcode: shirt.barcode, quantity: 4,
        sourceShelf: depot.locations[0].barcode!, targetShelf: depot.locations[1].barcode!, idempotencyKey: `trf-${run}-2`,
      });

    const first = await transfer();
    const resent = await transfer();

    expect(resent.movementNumber).toBe(first.movementNumber);
    expect(await stockAt(depot.locations[0].id, shirt.id)).toBe(6);
    expect(await stockAt(depot.locations[1].id, shirt.id)).toBe(4);
  });

  it('moves nothing for a barcode that names no product', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['C-01-01-01', 'C-01-01-02']);
    const [shirt] = await makeProduct('Keten Pantolon');
    await receive(depot.warehouse.id, depot.locations[0].id, shirt.id, 5);

    await expect(
      transferBetweenShelves({
        tenantId, userId, barcode: '8690000000000', quantity: 1,
        sourceShelf: depot.locations[0].barcode!, targetShelf: depot.locations[1].barcode!, idempotencyKey: `trf-${run}-3`,
      })
    ).rejects.toThrow("'8690000000000' barkodlu ürün bulunamadı.");
    expect(await stockAt(depot.locations[0].id, shirt.id)).toBe(5);
  });

  it('moves nothing when a typed shelf code exists in two warehouses', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['D-01-01-01']);
    const store = await makeWarehouse('STORE', 'Mağaza', ['D-01-01-01']);
    const [shirt] = await makeProduct('Keten Şort');
    await receive(depot.warehouse.id, depot.locations[0].id, shirt.id, 5);

    await expect(
      transferBetweenShelves({
        tenantId, userId, barcode: shirt.barcode, quantity: 1,
        sourceShelf: 'D-01-01-01', targetShelf: store.locations[0].barcode!, idempotencyKey: `trf-${run}-4`,
      })
    ).rejects.toThrow(/birden çok depoda var/);
    expect(await stockAt(depot.locations[0].id, shirt.id)).toBe(5);
  });
});

describe('handheld count scans', () => {
  it('opens a count draft only for a shelf of a running session', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['E-01-01-01']);
    const store = await makeWarehouse('STORE', 'Mağaza', ['E-01-01-02']);
    const session = await startCountSession({ tenantId, userId, warehouseId: depot.warehouse.id });

    await expect(createOperationDraft({ tenantId, userId, type: DraftType.COUNT })).rejects.toThrow(
      'Sayım taslağı bir sayım oturumu ve raf seçilerek açılır.'
    );
    await expect(
      createOperationDraft({ tenantId, userId, type: DraftType.COUNT, countSessionId: session.id, shelf: store.locations[0].barcode! })
    ).rejects.toThrow(/bu sayımın deposunda değil/);

    await completeCountSession({ tenantId, userId, sessionId: session.id });
    await expect(
      createOperationDraft({ tenantId, userId, type: DraftType.COUNT, countSessionId: session.id, shelf: 'E-01-01-01' })
    ).rejects.toThrow(`${session.sessionNumber} sayımı devam etmiyor; okutma yapılamaz.`);
  });

  it('adds saved scans to the counted quantity of the shelf line, save after save', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['F-01-01-01']);
    const [small] = await makeProduct('Keten Gömlek');
    await receive(depot.warehouse.id, depot.locations[0].id, small.id, 10);
    const session = await startCountSession({ tenantId, userId, warehouseId: depot.warehouse.id });
    const line = () =>
      superuserPrisma.countItem.findUniqueOrThrow({
        where: { sessionId_locationId_variantId: { sessionId: session.id, locationId: depot.locations[0].id, variantId: small.id } },
      });

    const first = await scanShelf(session.id, 'F-01-01-01', [small.barcode, small.barcode, small.barcode]);
    const recorded = await recordCountDraft({ tenantId, userId, draftId: first.id });
    expect(recorded).toMatchObject({ lineCount: 1, quantity: 3, locationCode: 'F-01-01-01', sessionNumber: session.sessionNumber });
    expect(await line()).toMatchObject({ expectedQuantity: 10, countedQuantity: 3, difference: -7, scannedByUserId: userId });

    const second = await scanShelf(session.id, depot.locations[0].barcode!, [small.barcode]);
    await recordCountDraft({ tenantId, userId, draftId: second.id });
    expect(await line()).toMatchObject({ countedQuantity: 4, difference: -6 });
    expect(await stockAt(depot.locations[0].id, small.id)).toBe(10);
  });

  it('expects the shelf stock at the moment of saving, so approval books only what the count found', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['G-01-01-01', 'G-01-01-02']);
    const [small, medium] = await makeProduct('Keten Ceket');
    await receive(depot.warehouse.id, depot.locations[0].id, small.id, 9);
    const session = await startCountSession({ tenantId, userId, warehouseId: depot.warehouse.id });
    // While the count runs, 2 leave the shelf and a size the session did not list arrives on it.
    await transferBetweenShelves({
      tenantId, userId, barcode: small.barcode, quantity: 2,
      sourceShelf: 'G-01-01-01', targetShelf: 'G-01-01-02', idempotencyKey: `cnt-${run}-g`,
    });
    await receive(depot.warehouse.id, depot.locations[0].id, medium.id, 2);

    const draft = await scanShelf(session.id, 'G-01-01-01', [...Array(7).fill(small.barcode), medium.barcode, medium.barcode]);
    await recordCountDraft({ tenantId, userId, draftId: draft.id });
    const line = (variantId: string) =>
      superuserPrisma.countItem.findUniqueOrThrow({
        where: { sessionId_locationId_variantId: { sessionId: session.id, locationId: depot.locations[0].id, variantId } },
      });
    expect(await line(small.id)).toMatchObject({ expectedQuantity: 7, countedQuantity: 7, difference: 0 });
    expect(await line(medium.id)).toMatchObject({ expectedQuantity: 2, countedQuantity: 2, difference: 0 });

    await completeCountSession({ tenantId, userId, sessionId: session.id });
    await approveCountSession({ tenantId, userId, sessionId: session.id });
    expect(await stockAt(depot.locations[0].id, small.id)).toBe(7);
    expect(await stockAt(depot.locations[0].id, medium.id)).toBe(2);
  });

  it('refuses a barcode that names no product and records nothing for it', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['H-01-01-01']);
    const session = await startCountSession({ tenantId, userId, warehouseId: depot.warehouse.id });
    const draft = await createOperationDraft({ tenantId, userId, type: DraftType.COUNT, countSessionId: session.id, shelf: 'H-01-01-01' });

    await expect(addScanEventToDraft({ tenantId, userId, draftId: draft.id, barcode: '12345' })).rejects.toThrow(
      "'12345' barkodlu ürün bulunamadı."
    );
    expect(await superuserPrisma.draftScanEvent.count({ where: { draftId: draft.id } })).toBe(0);
  });

  it('records a draft once, and keeps it waiting when its session no longer runs', async () => {
    const depot = await makeWarehouse('MAIN_WAREHOUSE', 'Ana Depo', ['J-01-01-01']);
    const [small] = await makeProduct('Keten Yelek');
    await receive(depot.warehouse.id, depot.locations[0].id, small.id, 4);
    const session = await startCountSession({ tenantId, userId, warehouseId: depot.warehouse.id });

    const saved = await scanShelf(session.id, 'J-01-01-01', [small.barcode]);
    await recordCountDraft({ tenantId, userId, draftId: saved.id });
    await expect(recordCountDraft({ tenantId, userId, draftId: saved.id })).rejects.toThrow(
      'Bu taslak zaten sayıma işlenmiş ya da silinmiş.'
    );

    const late = await scanShelf(session.id, 'J-01-01-01', [small.barcode]);
    await completeCountSession({ tenantId, userId, sessionId: session.id });
    await expect(recordCountDraft({ tenantId, userId, draftId: late.id })).rejects.toThrow(/artık devam etmiyor/);

    const counted = await superuserPrisma.countItem.findFirstOrThrow({ where: { sessionId: session.id, variantId: small.id } });
    expect(counted.countedQuantity).toBe(1);
    expect((await superuserPrisma.operationDraft.findUniqueOrThrow({ where: { id: late.id } })).status).toBe(DraftStatus.LOCAL_DRAFT);
    expect((await superuserPrisma.countSession.findUniqueOrThrow({ where: { id: session.id } })).status).toBe(CountStatus.WAITING_APPROVAL);
  });
});

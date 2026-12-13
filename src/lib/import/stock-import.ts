// Opening stock from a count sheet: the first quantity of a variant on a shelf, written through the
// ledger. A shelf that already has movements is corrected by count or adjustment, never from a file.
import { randomUUID } from 'node:crypto';
import { MovementType, Prisma } from '@prisma/client';
import { prisma, runAsTenant } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { Column, readTable, TableRow } from '@/lib/import/table';
import { fold, isScientificNumber, SCIENTIFIC_BARCODE } from '@/lib/import/product-import';
import { buildReport, ImportReport, ImportRow } from '@/lib/import/report';

type Key = 'sku' | 'size' | 'color' | 'barcode' | 'warehouse' | 'location' | 'quantity';

export const STOCK_COLUMNS: Column<Key>[] = [
  { key: 'sku', title: 'Ürün Kodu' },
  { key: 'size', title: 'Beden' },
  { key: 'color', title: 'Renk' },
  { key: 'barcode', title: 'Barkod' },
  { key: 'warehouse', title: 'Depo Kodu', required: true },
  { key: 'location', title: 'Raf Kodu', required: true },
  { key: 'quantity', title: 'Adet', required: true },
];

const DOCUMENT_NO = 'ACILIS-STOGU';
const MAX_QUANTITY = 1_000_000;

interface Entry {
  variantId: string;
  warehouseId: string;
  locationId: string;
  quantity: number;
  result: ImportRow;
}

const pair = (locationId: string, variantId: string) => `${locationId}/${variantId}`;

async function matchRows(db: Prisma.TransactionClient, tenantId: string, rows: TableRow<Key>[]) {
  const [variants, locations] = await Promise.all([
    db.productVariant.findMany({
      where: { tenantId, product: { isDeleted: false } },
      include: { product: true, barcodes: true },
    }),
    db.location.findMany({ where: { tenantId }, include: { warehouse: true } }),
  ]);
  const byBarcode = new Map(variants.flatMap((v) => v.barcodes.map((b) => [b.code, v] as const)));
  const byIdentity = new Map(variants.map((v) => [[fold(v.product.mainSku), fold(v.size), fold(v.color)].join('\u0000'), v]));
  const byShelf = new Map(locations.map((l) => [`${fold(l.warehouse.code)}\u0000${fold(l.code)}`, l]));

  const results: ImportRow[] = [];
  const entries: Entry[] = [];
  const seen = new Map<string, number>();

  for (const { line, values } of rows) {
    const text = (key: Key) => String(values[key]).trim();
    const result: ImportRow = {
      line,
      label: [text('sku') || text('barcode'), text('size'), text('color'), text('location')].filter(Boolean).join(' · '),
      status: 'error',
      messages: [],
    };
    results.push(result);

    const quantityText = text('quantity');
    // A prepared count sheet lists every variant; the ones not counted stay empty.
    if (!quantityText) {
      result.status = 'skip';
      result.messages.push('Adet boş, atlanacak.');
      continue;
    }
    if (!/^\d+$/.test(quantityText) || Number(quantityText) > MAX_QUANTITY) {
      result.messages.push(`Adet 0 ile ${MAX_QUANTITY} arasında tam sayı olmalı: "${quantityText}".`);
      continue;
    }
    const quantity = Number(quantityText);

    // Saving the count sheet in a spreadsheet can turn every barcode into a number; the row still
    // names its variant by product code, size and colour.
    const lost = isScientificNumber(text('barcode'));
    const barcode = lost ? '' : text('barcode');
    const barcodeMatch = barcode ? byBarcode.get(barcode) : undefined;
    const identity = text('sku') && text('size') && text('color');
    const identityMatch = identity
      ? byIdentity.get([fold(text('sku')), fold(text('size')), fold(text('color'))].join('\u0000'))
      : undefined;
    if (lost && !identityMatch) result.messages.push(SCIENTIFIC_BARCODE);
    else if (barcode && !barcodeMatch) result.messages.push('Barkod bulunamadı.');
    else if (identity && !identityMatch) result.messages.push('Bu ürün kodu, beden ve renk bulunamadı.');
    else if (barcodeMatch && identityMatch && barcodeMatch.id !== identityMatch.id) {
      result.messages.push('Barkod ile ürün kodu, beden ve renk farklı ürünleri gösteriyor.');
    } else if (!barcodeMatch && !identityMatch) {
      result.messages.push('Barkodu ya da ürün kodu, beden ve rengi yazın.');
    }

    const location = byShelf.get(`${fold(text('warehouse'))}\u0000${fold(text('location'))}`);
    if (!location) result.messages.push(`Raf bulunamadı: ${text('warehouse')} / ${text('location')}.`);

    const variant = barcodeMatch ?? identityMatch;
    if (result.messages.length || !variant || !location) continue;

    const key = pair(location.id, variant.id);
    if (seen.has(key)) {
      result.messages.push(`Aynı ürün ve raf ${seen.get(key)}. satırda da var.`);
      continue;
    }
    seen.set(key, line);
    result.label = [variant.product.mainSku, variant.size, variant.color, `${location.warehouse.code}/${location.code}`].join(' · ');
    if (quantity === 0) {
      result.status = 'skip';
      result.messages.push('Adet 0, stok girilmeyecek.');
      continue;
    }
    entries.push({ variantId: variant.id, warehouseId: location.warehouseId, locationId: location.id, quantity, result });
  }
  return { results, entries };
}

/** Marks each entry new, already entered, or blocked by what has happened on that shelf since. */
async function classify(db: Prisma.TransactionClient, tenantId: string, entries: Entry[]) {
  const variantIds = [...new Set(entries.map((e) => e.variantId))];
  const [items, balances] = await Promise.all([
    db.stockMovementItem.findMany({
      where: { tenantId, variantId: { in: variantIds } },
      include: { movement: { include: { reversedByMovement: true, reversalOfMovement: true } } },
    }),
    db.stockBalance.findMany({ where: { tenantId, variantId: { in: variantIds } } }),
  ]);

  const opened = new Map<string, number>();
  const moved = new Set<string>();
  for (const item of items) {
    const { movement } = item;
    // A reversed opening entry and its reversal cancel out, so the shelf can be entered again.
    if (movement.documentNo === DOCUMENT_NO && movement.reversedByMovement) continue;
    if (movement.reversalOfMovement?.documentNo === DOCUMENT_NO) continue;
    for (const locationId of [item.sourceLocationId, item.targetLocationId]) {
      if (!locationId) continue;
      const key = pair(locationId, item.variantId);
      if (movement.documentNo === DOCUMENT_NO) opened.set(key, item.quantity);
      else moved.add(key);
    }
  }
  const stocked = new Set(
    balances.filter((b) => b.quantity !== 0 || b.reservedQty !== 0).map((b) => pair(b.locationId, b.variantId))
  );

  for (const entry of entries) {
    const key = pair(entry.locationId, entry.variantId);
    const before = opened.get(key);
    if (before === entry.quantity) {
      entry.result.status = 'unchanged';
      entry.result.messages.push('Açılış stoğu zaten girilmiş.');
    } else if (before !== undefined) {
      entry.result.messages.push(`Açılış stoğu daha önce ${before} adet girildi. Farkı sayım veya stok düzeltmeyle girin.`);
    } else if (moved.has(key) || stocked.has(key)) {
      entry.result.messages.push('Bu rafta bu ürünün stoğu ya da hareketi var. Sayım veya stok düzeltme kullanın.');
    } else {
      entry.result.status = 'create';
      entry.result.messages.push(`${entry.quantity} adet girilecek.`);
    }
  }
}

export async function importOpeningStock(auth: AuthContext, bytes: Buffer, apply: boolean): Promise<ImportReport> {
  const rows = await readTable(bytes, STOCK_COLUMNS);
  const { tenantId, userId } = auth;

  return runAsTenant(tenantId, () =>
    prisma.$transaction(
      async (tx) => {
        // Same lock as the product import: two submissions never both find a shelf empty.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`import:${tenantId}`}))`;
        const { results, entries } = await matchRows(tx, tenantId, rows);
        await classify(tx, tenantId, entries);

        if (!apply || results.some((r) => r.status === 'error')) return buildReport(results, false);

        const fresh = entries.filter((e) => e.result.status === 'create');
        for (const warehouseId of new Set(fresh.map((e) => e.warehouseId))) {
          await executeStockMovement(tx, {
            tenantId,
            userId,
            type: MovementType.MANUAL_INCREASE,
            targetWarehouseId: warehouseId,
            documentNo: DOCUMENT_NO,
            notes: 'Açılış stoğu (dosyadan aktarım)',
            idempotencyKey: `${DOCUMENT_NO}-${randomUUID()}`,
            items: fresh
              .filter((e) => e.warehouseId === warehouseId)
              .map((e) => ({ variantId: e.variantId, targetLocationId: e.locationId, quantity: e.quantity })),
          });
        }
        fresh.forEach((e) => (e.result.messages = [`${e.quantity} adet girildi.`]));
        return buildReport(results, true);
      },
      { maxWait: 30_000, timeout: 180_000 }
    )
  );
}

/** A count sheet of the store's own variants, with the quantity left for the person counting. */
export async function openingStockSheet(auth: AuthContext): Promise<string[][]> {
  const { tenantId } = auth;
  const [variants, locations] = await Promise.all([
    prisma.productVariant.findMany({
      where: { tenantId, product: { isDeleted: false } },
      include: { product: true, barcodes: true },
      orderBy: [{ product: { mainSku: 'asc' } }, { color: 'asc' }, { size: 'asc' }],
    }),
    prisma.location.findMany({ where: { tenantId }, include: { warehouse: true }, take: 2 }),
  ]);
  // With a single shelf there is nothing to choose, so it is filled in.
  const only = locations.length === 1 ? locations[0] : null;
  return [
    STOCK_COLUMNS.map((c) => c.title),
    ...variants.map((v) => [
      v.product.mainSku,
      v.size,
      v.color,
      (v.barcodes.find((b) => b.isPrimary) ?? v.barcodes[0])?.code ?? '',
      only?.warehouse.code ?? '',
      only?.code ?? '',
      '',
    ]),
  ];
}

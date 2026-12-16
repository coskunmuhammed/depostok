// Bulk import of products, variants, barcodes and prices. A row is identified by product code, size
// and colour, so importing the same file again changes nothing.
import { randomUUID } from 'node:crypto';
import { BarcodeType, Prisma } from '@prisma/client';
import { prisma, runAsTenant } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { canViewCost } from '@/lib/cost-visibility';
import { validateBarcodeFormat } from '@/lib/barcode/barcode-engine';
import { calculateEan13Checksum } from '@/lib/services/product-service';
import { Cell, Column, parsePrice, readTable, TableRow } from '@/lib/import/table';
import { buildReport, ImportReport, ImportRow } from '@/lib/import/report';

type Key = 'sku' | 'name' | 'brand' | 'category' | 'size' | 'color' | 'barcode' | 'cost' | 'price' | 'vat';

export const PRODUCT_COLUMNS: Column<Key>[] = [
  { key: 'sku', title: 'Ürün Kodu', required: true },
  { key: 'name', title: 'Ürün Adı', required: true },
  { key: 'brand', title: 'Marka' },
  { key: 'category', title: 'Kategori' },
  { key: 'size', title: 'Beden', required: true },
  { key: 'color', title: 'Renk', required: true },
  { key: 'barcode', title: 'Barkod' },
  { key: 'cost', title: 'Alış Fiyatı', required: true },
  { key: 'price', title: 'Satış Fiyatı', required: true },
  { key: 'vat', title: 'KDV %' },
];

/**
 * Case-insensitive identity in Turkish. All of i, İ, ı and I count as one letter: ERP exports and
 * English keyboards write "SIYAH" for "Siyah".
 */
export const fold = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR').replace(/İ/g, 'I');

export const SCIENTIFIC_BARCODE = 'Barkod bilimsel sayıya dönüşmüş. Sütunu "Metin" yapıp barkodu yeniden yazın.';

/** What a spreadsheet leaves of a long barcode it took for a number, such as "8,69E+12". */
export const isScientificNumber = (value: string) => /^\d+([.,]\d+)?E\+\d+$/i.test(value);

const variantKey = (size: string, color: string) => `${fold(size)}\u0000${fold(color)}`;

interface ParsedRow {
  line: number;
  sku: string;
  name: string;
  brand: string;
  category: string;
  size: string;
  color: string;
  barcode: string;
  cost: number;
  price: number;
  vat: number | null;
  result: ImportRow;
}

function parseRow({ line, values }: TableRow<Key>): ParsedRow {
  const messages: string[] = [];
  const text = (cell: Cell) => String(cell).trim().replace(/\s+/g, ' ');
  const required = (key: Key, max: number) => {
    const value = text(values[key]);
    const title = PRODUCT_COLUMNS.find((c) => c.key === key)!.title;
    if (!value) messages.push(`${title} boş.`);
    else if (value.length > max) messages.push(`${title} en fazla ${max} karakter olabilir.`);
    return value;
  };

  const sku = required('sku', 40);
  const name = required('name', 160);
  const size = required('size', 20);
  const color = required('color', 40);

  const price = (key: 'cost' | 'price', title: string) => {
    const value = parsePrice(values[key]);
    if (value === null) messages.push(`${title} geçerli bir tutar değil: "${text(values[key])}".`);
    return value ?? 0;
  };
  const cost = price('cost', 'Alış Fiyatı');
  const sale = price('price', 'Satış Fiyatı');

  let vat: number | null = null;
  const vatText = text(values.vat).replace('%', '');
  if (vatText) {
    vat = Number(vatText.replace(',', '.'));
    if (!Number.isFinite(vat) || vat < 0 || vat > 100) messages.push('KDV 0 ile 100 arasında olmalı.');
  }

  const barcode = text(values.barcode);
  if (isScientificNumber(barcode)) {
    messages.push(SCIENTIFIC_BARCODE);
  } else if (barcode && !/^[A-Za-z0-9._-]{3,48}$/.test(barcode)) {
    messages.push('Barkod 3-48 harf, rakam, nokta veya tire olmalı.');
  } else if (/^\d{13}$/.test(barcode) && !validateBarcodeFormat(barcode, BarcodeType.EAN13).isValid) {
    messages.push('13 haneli barkodun kontrol basamağı hatalı (EAN-13).');
  }

  return {
    line,
    sku,
    name,
    brand: text(values.brand),
    category: text(values.category),
    size,
    color,
    barcode,
    cost,
    price: sale,
    vat,
    result: {
      line,
      label: [sku, name, size, color].filter(Boolean).join(' · '),
      status: messages.length ? 'error' : 'unchanged',
      messages,
    },
  };
}

function fail(row: ParsedRow, message: string) {
  row.result.status = 'error';
  row.result.messages.push(message);
}

/** Problems that only show when the rows are read together. */
function checkFile(rows: ParsedRow[]) {
  const variants = new Map<string, number>();
  const barcodes = new Map<string, number>();
  const products = new Map<string, ParsedRow>();
  for (const row of rows) {
    if (!row.sku) continue;
    const key = `${fold(row.sku)}\u0000${variantKey(row.size, row.color)}`;
    if (variants.has(key)) fail(row, `Aynı ürün, beden ve renk ${variants.get(key)}. satırda da var.`);
    else variants.set(key, row.line);

    if (row.barcode) {
      if (barcodes.has(row.barcode)) fail(row, `Aynı barkod ${barcodes.get(row.barcode)}. satırda da var.`);
      else barcodes.set(row.barcode, row.line);
    }

    const first = products.get(fold(row.sku));
    if (!first) {
      products.set(fold(row.sku), row);
      continue;
    }
    const differs = (
      [
        ['Ürün Adı', row.name, first.name],
        ['Marka', row.brand, first.brand],
        ['Kategori', row.category, first.category],
        ['KDV', String(row.vat ?? ''), String(first.vat ?? '')],
      ] as const
    ).filter(([, a, b]) => fold(a) !== fold(b));
    if (differs.length) {
      fail(row, `${differs.map(([title]) => title).join(', ')} aynı ürünün ${first.line}. satırından farklı.`);
    }
  }
}

async function loadCatalog(db: Prisma.TransactionClient, tenantId: string) {
  const [products, barcodes, brands, categories] = await Promise.all([
    db.product.findMany({
      where: { tenantId },
      include: { variants: { include: { barcodes: true } }, brand: true, category: true },
    }),
    db.barcode.findMany({ where: { tenantId }, select: { code: true, variantId: true } }),
    db.brand.findMany({ where: { tenantId } }),
    db.category.findMany({ where: { tenantId } }),
  ]);
  return { products, barcodes, brands, categories };
}

type Catalog = Awaited<ReturnType<typeof loadCatalog>>;

async function nextBarcodes(db: Prisma.TransactionClient, tenantId: string, count: number, taken: Set<string>) {
  const codes: string[] = [];
  while (codes.length < count) {
    const needed = count - codes.length;
    const sequence = await db.barcodeSequence.upsert({
      where: { tenantId_type: { tenantId, type: 'IMPORT_EAN13' } },
      update: { currentValue: { increment: needed } },
      create: { tenantId, type: 'IMPORT_EAN13', currentValue: needed },
    });
    for (let value = Number(sequence.currentValue) - needed + 1; value <= Number(sequence.currentValue); value++) {
      // Prefix 29 is reserved for in-store numbers, so it cannot clash with a manufacturer's barcode.
      const base = `29${String(value).padStart(10, '0')}`;
      const code = `${base}${calculateEan13Checksum(base)}`;
      if (!taken.has(code)) codes.push(code);
    }
  }
  return codes;
}

/** Works out what each row would do and, when `apply` is set and no row has an error, does it. */
async function planAndApply(db: Prisma.TransactionClient, auth: AuthContext, rows: ParsedRow[], apply: boolean) {
  const { tenantId } = auth;
  const catalog: Catalog = await loadCatalog(db, tenantId);

  const productBySku = new Map(catalog.products.map((p) => [fold(p.mainSku), p]));
  const barcodeOwner = new Map(catalog.barcodes.map((b) => [b.code, b.variantId]));
  const takenSkus = new Set(catalog.products.flatMap((p) => p.variants.map((v) => fold(v.variantSku))));
  const brandIds = new Map(catalog.brands.map((b) => [fold(b.name), b.id]));
  const categoryIds = new Map(catalog.categories.map((c) => [fold(c.name), c.id]));
  const categoryCodes = new Set(catalog.categories.map((c) => c.code));

  const newBrands: Prisma.BrandCreateManyInput[] = [];
  const newCategories: Prisma.CategoryCreateManyInput[] = [];
  const newProducts: Prisma.ProductCreateManyInput[] = [];
  const newVariants: Prisma.ProductVariantCreateManyInput[] = [];
  const newBarcodes: Prisma.BarcodeCreateManyInput[] = [];
  const generateFor: string[] = [];
  const productUpdates: { id: string; data: Prisma.ProductUncheckedUpdateInput }[] = [];
  const variantUpdates: { id: string; data: Prisma.ProductVariantUncheckedUpdateInput }[] = [];
  const priceHistory: Prisma.PriceHistoryCreateManyInput[] = [];

  const brandId = (name: string) => {
    if (!name) return undefined;
    let id = brandIds.get(fold(name));
    if (!id) {
      id = randomUUID();
      brandIds.set(fold(name), id);
      newBrands.push({ id, tenantId, name });
    }
    return id;
  };

  const categoryId = (name: string) => {
    if (!name) return undefined;
    let id = categoryIds.get(fold(name));
    if (!id) {
      id = randomUUID();
      categoryIds.set(fold(name), id);
      const base = `KAT-${fold(name).replace(/[^A-Z0-9ÇĞİÖŞÜ]+/g, '-').slice(0, 30)}`;
      let code = base;
      for (let n = 2; categoryCodes.has(code); n++) code = `${base}-${n}`;
      categoryCodes.add(code);
      newCategories.push({ id, tenantId, name, code });
    }
    return id;
  };

  const variantSku = (sku: string, size: string, color: string) => {
    const base = `${sku}-${fold(color).slice(0, 3)}-${size}`;
    let candidate = base;
    // "Koyu Mavi" and "Koyu Gri" shorten to the same three letters.
    for (let n = 2; takenSkus.has(fold(candidate)); n++) candidate = `${base}-${n}`;
    takenSkus.add(fold(candidate));
    return candidate;
  };

  const groups = new Map<string, ParsedRow[]>();
  for (const row of rows) {
    if (row.result.status === 'error') continue;
    groups.set(fold(row.sku), [...(groups.get(fold(row.sku)) ?? []), row]);
  }

  for (const [skuKey, group] of groups) {
    const existing = productBySku.get(skuKey);
    const first = group[0];
    if (existing?.isDeleted) {
      group.forEach((row) => fail(row, 'Bu ürün kodu silinmiş bir ürüne ait.'));
      continue;
    }

    const variants = new Map(existing?.variants.map((v) => [variantKey(v.size, v.color), v]));
    // A colour or size already in use keeps its spelling on the new variants.
    const spelling = new Map<string, string>();
    for (const v of existing?.variants ?? []) {
      spelling.set(`s${fold(v.size)}`, v.size);
      spelling.set(`c${fold(v.color)}`, v.color);
    }
    const spell = (kind: 's' | 'c', value: string) => {
      const key = `${kind}${fold(value)}`;
      if (!spelling.has(key)) spelling.set(key, value);
      return spelling.get(key)!;
    };

    const current = (v: NonNullable<typeof existing>['variants'][number]) => ({
      price: Number(v.salePrice ?? existing!.salePrice),
      cost: Number(v.costPrice ?? existing!.purchasePrice),
    });

    // The product's own price only moves when the file speaks for every variant it has.
    const coversAll = !existing || existing.variants.every((v) => group.some((r) => variantKey(r.size, r.color) === variantKey(v.size, v.color)));
    const pricesChange = group.some((r) => {
      const v = variants.get(variantKey(r.size, r.color));
      return v && (current(v).price !== r.price || current(v).cost !== r.cost);
    });
    const basePrice = !existing || (coversAll && pricesChange) ? first.price : Number(existing.salePrice);
    const baseCost = !existing || (coversAll && pricesChange) ? first.cost : Number(existing.purchasePrice);
    const override = (value: number, base: number) => (value === base ? null : value);

    const productId = existing?.id ?? randomUUID();
    const productChanges: string[] = [];
    if (!existing) {
      newProducts.push({
        id: productId,
        tenantId,
        name: first.name,
        mainSku: first.sku,
        brandId: brandId(first.brand),
        categoryId: categoryId(first.category),
        purchasePrice: baseCost,
        salePrice: basePrice,
        vatRate: first.vat ?? 20,
      });
    } else {
      const data: Prisma.ProductUncheckedUpdateInput = {};
      if (existing.name !== first.name) {
        data.name = first.name;
        productChanges.push(`Ürün adı: ${existing.name} → ${first.name}`);
      }
      if (first.brand && fold(existing.brand?.name ?? '') !== fold(first.brand)) {
        data.brandId = brandId(first.brand);
        productChanges.push(`Marka: ${first.brand}`);
      }
      if (first.category && fold(existing.category?.name ?? '') !== fold(first.category)) {
        data.categoryId = categoryId(first.category);
        productChanges.push(`Kategori: ${first.category}`);
      }
      if (first.vat !== null && Number(existing.vatRate) !== first.vat) {
        data.vatRate = first.vat;
        productChanges.push(`KDV: %${Number(existing.vatRate)} → %${first.vat}`);
      }
      if (basePrice !== Number(existing.salePrice)) data.salePrice = basePrice;
      if (baseCost !== Number(existing.purchasePrice)) data.purchasePrice = baseCost;
      if (Object.keys(data).length) productUpdates.push({ id: existing.id, data });
    }

    for (const row of group) {
      const variant = variants.get(variantKey(row.size, row.color));
      const owner = row.barcode ? barcodeOwner.get(row.barcode) : undefined;
      if (owner && owner !== variant?.id) {
        fail(row, 'Bu barkod başka bir ürün çeşidinde kayıtlı.');
        continue;
      }

      if (!variant) {
        const id = randomUUID();
        const size = spell('s', row.size);
        const color = spell('c', row.color);
        newVariants.push({
          id,
          tenantId,
          productId,
          size,
          color,
          variantSku: variantSku(existing?.mainSku ?? first.sku, size, color),
          salePrice: override(row.price, basePrice),
          costPrice: override(row.cost, baseCost),
        });
        if (row.barcode) {
          newBarcodes.push({
            tenantId,
            variantId: id,
            code: row.barcode,
            type: /^\d{13}$/.test(row.barcode) ? BarcodeType.EAN13 : BarcodeType.CODE128,
          });
        } else {
          generateFor.push(id);
        }
        row.result.status = 'create';
        row.result.messages.push(row.barcode ? 'Yeni çeşit' : 'Yeni çeşit, barkod otomatik verilecek', ...productChanges);
        continue;
      }

      const changes = [...productChanges];
      const before = current(variant);
      if (before.price !== row.price) changes.push(`Satış fiyatı: ${before.price} → ${row.price}`);
      if (before.cost !== row.cost) {
        // The preview reaches the user as text, past apiRoute's filter, so the stored price is named only to COST_VIEW.
        // Worded without a tense: the same line reports the change after it is applied.
        changes.push(canViewCost(auth) ? `Alış fiyatı: ${before.cost} → ${row.cost}` : `Yeni alış fiyatı: ${row.cost}`);
      }

      const salePrice = override(row.price, basePrice);
      const costPrice = override(row.cost, baseCost);
      const stored = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));
      // Rewritten when the product's own price moves too, so an unchanged variant keeps its price.
      if (before.price !== row.price || before.cost !== row.cost || (coversAll && pricesChange)) {
        if (stored(variant.salePrice) !== salePrice || stored(variant.costPrice) !== costPrice) {
          variantUpdates.push({ id: variant.id, data: { salePrice, costPrice } });
        }
      }
      if (before.price !== row.price) {
        priceHistory.push({
          tenantId,
          variantId: variant.id,
          oldPrice: before.price,
          newPrice: row.price,
          changedById: auth.userId,
          changeReason: 'Dosyadan toplu aktarım',
        });
      }
      if (row.barcode && !owner) {
        newBarcodes.push({
          tenantId,
          variantId: variant.id,
          code: row.barcode,
          type: /^\d{13}$/.test(row.barcode) ? BarcodeType.EAN13 : BarcodeType.CODE128,
          isPrimary: variant.barcodes.length === 0,
        });
        changes.push(`Barkod eklenecek: ${row.barcode}`);
      }
      row.result.status = changes.length ? 'update' : 'unchanged';
      row.result.messages.push(...changes);
    }
  }

  // All or nothing: a file with a bad row is corrected and uploaded again.
  if (!apply || rows.some((row) => row.result.status === 'error')) {
    return buildReport(rows.map((r) => r.result), false);
  }

  const taken = new Set([...barcodeOwner.keys(), ...newBarcodes.map((b) => b.code)]);
  const generated = generateFor.length ? await nextBarcodes(db, tenantId, generateFor.length, taken) : [];
  generateFor.forEach((variantId, i) =>
    newBarcodes.push({ tenantId, variantId, code: generated[i], type: BarcodeType.EAN13 })
  );

  await db.brand.createMany({ data: newBrands });
  await db.category.createMany({ data: newCategories });
  await db.product.createMany({ data: newProducts });
  await db.productVariant.createMany({ data: newVariants });
  await db.barcode.createMany({ data: newBarcodes });
  for (const { id, data } of productUpdates) await db.product.update({ where: { id }, data });
  for (const { id, data } of variantUpdates) await db.productVariant.update({ where: { id }, data });
  await db.priceHistory.createMany({ data: priceHistory });
  await db.auditLog.create({
    data: {
      tenantId,
      userId: auth.userId,
      action: 'PRODUCT_IMPORT',
      entity: 'Product',
      details: {
        rows: rows.length,
        products: newProducts.length,
        variants: newVariants.length,
        barcodes: newBarcodes.length,
        updatedVariants: variantUpdates.length,
      },
    },
  });
  for (const { result } of rows) {
    result.messages = result.messages.map((m) => m.replace('verilecek', 'verildi').replace('Barkod eklenecek:', 'Barkod eklendi:'));
  }
  return buildReport(rows.map((r) => r.result), true);
}

export async function importProducts(auth: AuthContext, bytes: Buffer, apply: boolean): Promise<ImportReport> {
  const rows = (await readTable(bytes, PRODUCT_COLUMNS)).map(parseRow);
  checkFile(rows);
  return runAsTenant(auth.tenantId, () =>
    prisma.$transaction(
      async (tx) => {
        // Held until commit, so a double submit sees the first one's rows and adds none.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`import:${auth.tenantId}`}))`;
        return planAndApply(tx, auth, rows, apply);
      },
      { maxWait: 30_000, timeout: 120_000 }
    )
  );
}

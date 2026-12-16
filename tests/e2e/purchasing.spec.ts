// Intent: the purchasing screens create real records through the existing APIs and never show sample rows.
import { test, expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { clickAndAwaitResponse } from '../support/await-response';
import { requireEnv } from '../support/env';
import type { PermissionCode } from '../../src/lib/permissions';

const SKU = 'TSH-2026-001-BLK-S'; // seeded variant: cost 180, VAT 20, stock on shelf A-01-01-01
const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function data(response: Awaited<ReturnType<APIRequestContext['get']>>) {
  const body: any = await response.json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  return body.data;
}

async function fixtures(api: APIRequestContext) {
  const supplier = await data(await api.post('/api/supplier', { data: { company: `Ege Tekstil ${unique()}` } }));
  const warehouses = await data(await api.get('/api/v1/warehouses'));
  const warehouse = warehouses.find((w: any) => w.code === 'DEPO-MAIN');
  const products = await data(await api.get('/api/product'));
  const product = products.find((p: any) => p.mainSku === 'TSH-2026-001');
  const variant = product.variants.find((v: any) => v.variantSku === SKU);
  const locations = await data(await api.get(`/api/location?warehouseId=${warehouse.id}`));
  const location = locations.find((l: any) => l.code === 'A-01-01-01');
  const store = warehouses.find((w: any) => w.code === 'DEPO-STORE');
  return { supplier, warehouse, store, variant, location };
}

async function stockOnShelf(api: APIRequestContext, locationId: string) {
  const products = await data(await api.get('/api/product'));
  const variant = products.flatMap((p: any) => p.variants).find((v: any) => v.variantSku === SKU);
  return variant.stockBalances.find((b: any) => b.locationId === locationId)?.quantity ?? 0;
}

// 10 units at 180 with 20% VAT, less `discountAmount` (₺) on the line.
async function approvedOrder(api: APIRequestContext, f: Awaited<ReturnType<typeof fixtures>>, discountAmount = 0) {
  const order = await data(
    await api.post('/api/v1/purchase-orders', {
      data: {
        supplierId: f.supplier.id,
        warehouseId: f.warehouse.id,
        items: [{ variantId: f.variant.id, orderedQuantity: 10, unitCost: 180, discountAmount }],
      },
    })
  );
  await data(await api.post(`/api/v1/purchase-orders/${order.id}/approve`));
  return order;
}

// `quantity` of the approved order's 10 units received, all of them unless said otherwise.
async function completedReceipt(api: APIRequestContext, f: Awaited<ReturnType<typeof fixtures>>, order: any, quantity = 10) {
  const receipt = await data(
    await api.post('/api/v1/goods-receipts', {
      data: {
        supplierId: f.supplier.id,
        purchaseOrderId: order.id,
        warehouseId: f.warehouse.id,
        deliveryNoteNumber: `IRS-${unique()}`,
        items: [
          {
            variantId: f.variant.id,
            purchaseOrderItemId: order.items[0].id,
            targetLocationId: f.location.id,
            deliveredQuantity: quantity,
            acceptedQuantity: quantity,
            unitCostSnapshot: 180,
          },
        ],
      },
    })
  );
  await data(
    await api.post(`/api/v1/goods-receipts/${receipt.id}/complete`, { headers: { 'x-idempotency-key': `E2E-${receipt.id}` } })
  );
  return (await data(await api.get('/api/v1/goods-receipts'))).find((r: any) => r.id === receipt.id);
}

// Replenishment reads shared stock and pending transfers, so each of its tests brings its own variant:
// none in the store (target 30 by default) and `mainStock` units in the main warehouse.
async function freshVariant(api: APIRequestContext, f: Awaited<ReturnType<typeof fixtures>>, mainStock: number) {
  const mainSku = `GMLK-${unique()}`;
  const product = await data(
    await api.post('/api/product', { data: { name: 'Keten Gömlek', mainSku, purchasePrice: 150, salePrice: 390 } })
  );
  const [variant] = await data(
    await api.post('/api/product/generate-variants', { data: { productId: product.id, sizes: ['M'], colors: ['Lacivert'] } })
  );
  const receipt = await data(
    await api.post('/api/v1/goods-receipts', {
      data: {
        supplierId: f.supplier.id,
        warehouseId: f.warehouse.id,
        deliveryNoteNumber: `IRS-${unique()}`,
        items: [
          {
            variantId: variant.id,
            targetLocationId: f.location.id,
            deliveredQuantity: mainStock,
            acceptedQuantity: mainStock,
            unitCostSnapshot: 150,
          },
        ],
      },
    })
  );
  await data(
    await api.post(`/api/v1/goods-receipts/${receipt.id}/complete`, { headers: { 'x-idempotency-key': `E2E-${receipt.id}` } })
  );
  return variant;
}

// What the replenishment screen and its order form read and write, without COST_VIEW.
const BUYER: PermissionCode[] = [
  'REPLENISHMENT_VIEW', 'RETAIL_REGISTER_VIEW', 'STOCK_VIEW', 'PRODUCT_VIEW',
  'SUPPLIER_MANAGE', 'PURCHASE_ORDER_VIEW', 'PURCHASE_ORDER_CREATE',
];

/** A new user of the seeded store holding BUYER only, signed in on a page of their own in an English-language browser. */
async function signedInWithoutCostView(browser: Browser) {
  const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
  const email = `satinalma-${unique()}@didimkiyi.com`;
  const password = 'Kiyi-Sifresi-7!';
  try {
    const { id: tenantId } = await db.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } });
    const permissions = await db.permission.findMany({ where: { code: { in: BUYER } } });
    await db.user.create({
      data: {
        tenantId,
        name: 'Selin Aydın',
        email,
        passwordHash: await bcrypt.hash(password, 10),
        mustChangePassword: false,
        userRoles: {
          create: {
            role: {
              create: {
                tenantId,
                name: `SATINALMA-${unique()}`,
                rolePermissions: { create: permissions.map((p) => ({ permissionId: p.id })) },
              },
            },
          },
        },
      },
    });
  } finally {
    await db.$disconnect();
  }
  const context = await browser.newContext({ locale: 'en-US', storageState: { cookies: [], origins: [] } });
  expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBe(true);
  return context.newPage();
}

const next = async (page: Page, times: number) => {
  for (let i = 0; i < times; i++) await page.getByRole('button', { name: 'İleri →' }).click();
};

// Opens the invoice wizard on a goods receipt and stops at its lines; returns the invoice number it typed.
async function invoiceWizardAtLines(page: Page, receiptId: string) {
  await page.goto('/invoices');
  await page.getByRole('button', { name: 'Yeni Fatura Kaydet' }).click();
  await page.getByLabel('Tamamlanmış Mal Kabul').selectOption(receiptId);
  await next(page, 1);
  const invoiceNumber = `FAT-${unique()}`;
  await page.getByLabel('Fatura Numarası').fill(invoiceNumber);
  await next(page, 1);
  return invoiceNumber;
}

const lineDiscount = (page: Page) => page.getByLabel(/^Satır İskontosu \(₺\):/);

test('purchase order wizard saves a draft order for the chosen supplier and product', async ({ page }) => {
  const f = await fixtures(page.request);
  await page.goto('/purchase-orders');
  await page.getByRole('button', { name: 'Yeni Sipariş Oluştur' }).click();
  await page.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
  await next(page, 1);
  await page.getByLabel('Teslim Edilecek Depo').selectOption(f.warehouse.id);
  await next(page, 1);
  await page.getByLabel('Listeden ürün ekle').selectOption(f.variant.id);
  await next(page, 1);
  await page.getByLabel(`Sipariş Miktarı: ${SKU}`).fill('10');
  await next(page, 2);
  await page.getByRole('button', { name: 'Siparişi Kaydet' }).click();

  const row = page.getByRole('row').filter({ hasText: f.supplier.company });
  await expect(row).toContainText('Taslak');
  await expect(row).toContainText('2.160,00');
});

// Intent (the task's ask): the damaged units of a receipt go onto a quarantine shelf of the warehouse, never onto
// a shelf the till sells from.
test('goods receipt wizard posts sound units to the shelf and damaged units to quarantine, and updates the order', async ({ page }) => {
  const f = await fixtures(page.request);
  const quarantine = await data(
    await page.request.post('/api/location', {
      data: { warehouseId: f.warehouse.id, zone: 'K', aisle: unique().replace(/\D/g, '').slice(-10), rack: '01', shelf: '01', purpose: 'QUARANTINE' },
    })
  );
  const order = await approvedOrder(page.request, f);
  const before = await stockOnShelf(page.request, f.location.id);

  await page.goto('/goods-receipts');
  await page.getByRole('button', { name: 'Yeni Mal Kabul Başlat' }).click();
  await page.getByLabel('Satın Alma Siparişi', { exact: true }).selectOption(order.id);
  await next(page, 1);
  const deliveryNote = `IRS-${unique()}`;
  await page.getByLabel('Tedarikçi İrsaliye Numarası').fill(deliveryNote);
  await next(page, 2);
  await page.getByLabel(/^Sağlam Kabul:/).fill('4');
  await page.getByLabel(/^Hasarlı Kabul:/).fill('1');
  await next(page, 1);
  await page.getByLabel('Sağlam Ürün Yerleştirilecek Raf').selectOption(f.location.id);
  const quarantineShelf = page.getByLabel('Hasarlı Ürün Karantina Lokasyonu');
  await expect(quarantineShelf.locator('option', { hasText: quarantine.code })).toHaveCount(1);
  await expect(quarantineShelf.locator('option', { hasText: f.location.code })).toHaveCount(0);
  await quarantineShelf.selectOption(quarantine.id);
  await next(page, 1);
  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/goods-receipts\/[^/]+\/complete$/, () =>
    page.getByRole('button', { name: 'Kesinleştir ve Stoklara Aktar' }).click()
  );

  await expect(page.getByRole('row').filter({ hasText: deliveryNote })).toContainText('Tamamlandı');
  expect(await stockOnShelf(page.request, f.location.id)).toBe(before + 4);
  expect(await stockOnShelf(page.request, quarantine.id)).toBe(1);
  const orders = await data(await page.request.get('/api/v1/purchase-orders'));
  expect(orders.find((o: any) => o.id === order.id).status).toBe('PARTIALLY_RECEIVED');
});

test('invoice wizard records the invoice of a goods receipt and matches it', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f);
  const receipt = await completedReceipt(page.request, f, order);

  const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
  await next(page, 1);
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

  const row = page.getByRole('row').filter({ hasText: invoiceNumber });
  // Exact, because the row's "Yeniden Eşleştir" button also contains the word.
  await expect(row.getByText('Eşleşti', { exact: true })).toBeVisible();
  await expect(row).toContainText('2.160,00');
});

// Intent (this test and the next two): the invoice wizard brings each order line's discount and lets it be
// edited, so the invoice of an order with a line discount, entered on screen as the supplier billed it, matches.
// With the discount field behind a button, a discount brought from the order is on screen without a press.
test('invoice wizard brings the order line discount and the invoice of a discounted order matches', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f, 100);
  const receipt = await completedReceipt(page.request, f, order);

  const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
  await expect(lineDiscount(page)).toBeVisible();
  await expect(lineDiscount(page)).toHaveValue('100');
  await next(page, 1);
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

  const row = page.getByRole('row').filter({ hasText: invoiceNumber });
  await expect(row.getByText('Eşleşti', { exact: true })).toBeVisible();
  // (10 × 180 − 100) × 1.20
  await expect(row).toContainText('2.040,00');
});

test('invoice wizard gives a partial goods receipt its share of the order line discount', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f, 100);
  const receipt = await completedReceipt(page.request, f, order, 5);

  const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
  // 100 × 5 / 10
  await expect(lineDiscount(page)).toHaveValue('50');
  await next(page, 1);
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

  const row = page.getByRole('row').filter({ hasText: invoiceNumber });
  await expect(row.getByText('Eşleşti', { exact: true })).toBeVisible();
  // (5 × 180 − 50) × 1.20
  await expect(row).toContainText('1.020,00');
});

test('invoice wizard saves the discount typed over the one brought from the order', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f, 100);
  const receipt = await completedReceipt(page.request, f, order);

  const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
  // The supplier's invoice gives 60 off instead of the 100 agreed on the order.
  await lineDiscount(page).fill('60');
  await next(page, 1);
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

  // (10 × 180 − 60) × 1.20
  await expect(page.getByRole('row').filter({ hasText: invoiceNumber })).toContainText('2.088,00');
  const stored = await data(await page.request.get(`/api/v1/invoices?supplierId=${f.supplier.id}`));
  expect(Number(stored.find((i: any) => i.supplierInvoiceNumber === invoiceNumber).items[0].discountAmount)).toBe(60);
});

// Intent: a line with no discount shows an "İskonto ekle" button instead of an always open discount box, and
// pressing it opens the box for typing the discount.
test('invoice wizard opens the line discount from its button and saves what is typed', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f);
  const receipt = await completedReceipt(page.request, f, order);

  const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
  await expect(lineDiscount(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^İskonto ekle:/ }).click();
  await expect(lineDiscount(page)).toBeFocused();
  await page.keyboard.type('40');
  await expect(lineDiscount(page)).toHaveValue('40');
  await next(page, 1);
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

  // (10 × 180 − 40) × 1.20
  await expect(page.getByRole('row').filter({ hasText: invoiceNumber })).toContainText('2.112,00');
  const stored = await data(await page.request.get(`/api/v1/invoices?supplierId=${f.supplier.id}`));
  expect(Number(stored.find((i: any) => i.supplierInvoiceNumber === invoiceNumber).items[0].discountAmount)).toBe(40);
});

// Intent: the panel is in Turkish, so the invoice list names each match outcome in Turkish while the stored
// codes stay as they are, and an invoice with several differences gets a colour of its own.
test('invoice list names each match outcome in Turkish and colours several differences apart', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f);
  const receipt = await completedReceipt(page.request, f, order);
  // The order is 10 units at 180 with 20% VAT.
  const outcomes = [
    { code: 'MATCHED', label: 'Eşleşti', line: { invoicedQuantity: 10, unitPrice: 180, vatRate: 20 } },
    { code: 'PRICE_MISMATCH', label: 'Fiyat Farkı', line: { invoicedQuantity: 10, unitPrice: 195, vatRate: 20 } },
    { code: 'TAX_MISMATCH', label: 'KDV Farkı', line: { invoicedQuantity: 10, unitPrice: 180, vatRate: 10 } },
    { code: 'QUANTITY_MISMATCH', label: 'Miktar Farkı', line: { invoicedQuantity: 12, unitPrice: 180, vatRate: 20 } },
    { code: 'MULTIPLE_MISMATCH', label: 'Birden Fazla Fark', line: { invoicedQuantity: 10, unitPrice: 195, vatRate: 10 } },
    { code: 'MANUAL_REVIEW', label: 'İnceleme Bekliyor', line: { invoicedQuantity: 10, unitPrice: 180, vatRate: 20 }, unmatched: true },
  ].map((o, i) => ({ ...o, number: `FAT-${i + 1}-${unique()}` }));

  for (const o of outcomes) {
    const invoice = await data(
      await page.request.post('/api/v1/invoices', {
        data: {
          supplierInvoiceNumber: o.number,
          supplierId: f.supplier.id,
          purchaseOrderId: order.id,
          goodsReceiptId: receipt.id,
          invoiceDate: new Date().toISOString(),
          items: [
            { ...o.line, variantId: f.variant.id, purchaseOrderItemId: order.items[0].id, goodsReceiptItemId: receipt.items[0].id },
          ],
        },
      })
    );
    if (!o.unmatched) await data(await page.request.post(`/api/v1/invoices/${invoice.id}/match`));
  }

  const stored = await data(await page.request.get(`/api/v1/invoices?supplierId=${f.supplier.id}`));
  for (const o of outcomes) {
    expect(stored.find((i: any) => i.supplierInvoiceNumber === o.number).status).toBe(o.code);
  }

  await page.goto('/invoices');
  const colours: Record<string, string> = {};
  for (const o of outcomes) {
    const row = page.getByRole('row').filter({ hasText: o.number });
    const badge = row.getByText(o.label, { exact: true });
    await expect(badge).toBeVisible();
    await expect(row).not.toContainText(o.code.replace(/_/g, ' '));
    colours[o.code] = await badge.evaluate((el) => getComputedStyle(el).backgroundColor);
  }
  const { MULTIPLE_MISMATCH: multiple, ...others } = colours;
  expect(Object.values(others)).not.toContain(multiple);
  // Slate 100, what the badge falls back to for a status without a colour of its own.
  expect(multiple).not.toBe('rgb(241, 245, 249)');
});

// Intent: the panel is in Turkish, so refusing an order names its status in Turkish, not by its code.
test('approving an order that is already approved is refused with the status named in Turkish', async ({ page }) => {
  const order = await approvedOrder(page.request, await fixtures(page.request));

  const again = await page.request.post(`/api/v1/purchase-orders/${order.id}/approve`);
  expect(again.ok()).toBe(false);
  expect((await again.json()).error).toBe(
    'Yalnızca Taslak veya Onay Bekliyor durumundaki siparişler onaylanabilir. (Mevcut: Onaylandı)'
  );
});

test('supplier return wizard drafts a return that takes stock off the shelf when completed', async ({ page }) => {
  const f = await fixtures(page.request);
  const before = await stockOnShelf(page.request, f.location.id);

  await page.goto('/supplier-returns');
  await page.getByRole('button', { name: 'Yeni İade Kaydı Oluştur' }).click();
  await page.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
  await page.getByLabel('Çıkış Deposu').selectOption(f.warehouse.id);
  await page.getByLabel('İade Gerekçesi').fill('Dikiş hatası');
  await next(page, 1);
  await page.getByLabel('Stoktan ürün ekle').selectOption(`${f.variant.id}:${f.location.id}`);
  await page.getByLabel(/^İade Miktarı:/).fill(String(before + 1));
  await next(page, 1);
  await page.getByRole('button', { name: 'İade Taslağını Kaydet' }).click();
  const refusal = page.getByRole('alert').filter({ hasText: 'İade miktarı' });
  await expect(refusal).toBeVisible();
  // Going back to correct the quantity must not carry the refusal along.
  await page.getByRole('button', { name: '← Geri' }).click();
  await page.getByLabel(/^İade Miktarı:/).fill('2');
  await next(page, 1);
  await expect(refusal).toBeHidden();
  await page.getByRole('button', { name: 'İade Taslağını Kaydet' }).click();

  const row = page.getByRole('row').filter({ hasText: f.supplier.company });
  await expect(row).toContainText('Taslak');
  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/supplier-returns\/[^/]+\/complete$/, () =>
    row.getByRole('button', { name: 'İadeyi Tamamla' }).click()
  );
  await expect(row).toContainText('Tamamlandı');
  expect(await stockOnShelf(page.request, f.location.id)).toBe(before - 2);
});

test('replenishment suggestion becomes a purchase order for what the main warehouse cannot cover', async ({ page }) => {
  const f = await fixtures(page.request);
  const variant = await freshVariant(page.request, f, 10);

  await page.goto('/replenishment');
  await page.getByLabel(`Seç: ${variant.variantSku}`).check();
  await page.getByRole('button', { name: 'Satın Alma Siparişi Oluştur' }).click();
  await page.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
  const row = page.locator('label').filter({ has: page.locator(`input[aria-label="Sipariş Miktarı: ${variant.variantSku}"]`) });
  await expect(row).toContainText('açık sipariş 0');
  await expect(page.getByLabel(`Sipariş Miktarı: ${variant.variantSku}`)).toHaveValue('20');
  await page.getByRole('button', { name: 'Sipariş Taslağını Kaydet' }).click();
  await expect(page.getByRole('status')).toContainText('satın alma siparişi taslağı oluşturuldu');

  const orders = await data(await page.request.get(`/api/v1/purchase-orders?supplierId=${f.supplier.id}`));
  expect(orders).toHaveLength(1);
  const line = orders[0].items.find((i: any) => i.variantId === variant.id);
  expect(line.orderedQuantity).toBe(20);
  expect(Number(line.unitCost)).toBe(150);

  // The 20 units are now on order, so the same suggestion proposes nothing more.
  await page.getByRole('button', { name: 'Satın Alma Siparişi Oluştur' }).click();
  // The field reads 0 while orders load, so wait for the loaded open-order count first.
  await expect(row).toContainText('açık sipariş 20');
  await expect(page.getByLabel(`Sipariş Miktarı: ${variant.variantSku}`)).toHaveValue('0');
});

// Intent: a user without COST_VIEW is not shown the purchase price, so the order drafted from a
// suggestion carries the unit cost they type; the saved order cannot be edited, so a silent 0 would stay.
// The cost box is a money box, so "162,50" typed key by key in an English-language browser saves 162,50, never 16250.
test('replenishment order by a user without cost view asks for the unit cost and saves the typed one', async ({ page, browser }) => {
  const f = await fixtures(page.request);
  const variant = await freshVariant(page.request, f, 10);
  const buyer = await signedInWithoutCostView(browser);
  try {
    await buyer.goto('/replenishment');
    await buyer.getByLabel(`Seç: ${variant.variantSku}`).check();
    await buyer.getByRole('button', { name: 'Satın Alma Siparişi Oluştur' }).click();
    await buyer.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
    const quantity = buyer.getByLabel(`Sipariş Miktarı: ${variant.variantSku}`);
    await expect(buyer.locator('label').filter({ has: quantity })).toContainText('açık sipariş 0');
    // Other suggestions are selected too; only this product is ordered.
    for (const other of await buyer.getByLabel(/^Sipariş Miktarı: /).all()) {
      if ((await other.getAttribute('aria-label')) !== `Sipariş Miktarı: ${variant.variantSku}`) await other.fill('0');
    }
    const cost = buyer.getByLabel(`Birim Maliyet (₺): ${variant.variantSku}`);
    await expect(cost).toHaveValue('');
    await buyer.getByRole('button', { name: 'Sipariş Taslağını Kaydet' }).click();
    await expect(buyer.getByText(`Birim maliyet girin: ${variant.variantSku}`)).toBeVisible();

    await cost.pressSequentially('162,50');
    await buyer.getByRole('button', { name: 'Sipariş Taslağını Kaydet' }).click();
    await expect(buyer.getByRole('status')).toContainText('satın alma siparişi taslağı oluşturuldu');
  } finally {
    await buyer.context().close();
  }

  const orders = await data(await page.request.get(`/api/v1/purchase-orders?supplierId=${f.supplier.id}`));
  expect(orders).toHaveLength(1);
  expect(orders[0].items).toHaveLength(1);
  expect(orders[0].items[0].variantId).toBe(variant.id);
  expect(orders[0].items[0].orderedQuantity).toBe(20);
  expect(Number(orders[0].items[0].unitCost)).toBe(162.5);
});

// Intent: a user without COST_VIEW is not shown the purchase price, so the purchase order form opens a line's unit
// cost empty and does not save the order until a cost is typed; an order saved at 0 cannot be edited.
test('purchase order wizard by a user without cost view opens the unit cost empty and does not save it empty', async ({ page, browser }) => {
  const f = await fixtures(page.request);
  const buyer = await signedInWithoutCostView(browser);
  try {
    await buyer.goto('/purchase-orders');
    await buyer.getByRole('button', { name: 'Yeni Sipariş Oluştur' }).click();
    await buyer.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
    await next(buyer, 1);
    await buyer.getByLabel('Teslim Edilecek Depo').selectOption(f.warehouse.id);
    await next(buyer, 1);
    await buyer.getByLabel('Listeden ürün ekle').selectOption(f.variant.id);
    await next(buyer, 1);
    await expect(buyer.getByLabel(`Birim Maliyet (₺): ${SKU}`)).toHaveValue('');
    await next(buyer, 2);
    await buyer.getByRole('button', { name: 'Siparişi Kaydet' }).click();
    await expect(buyer.getByRole('alert').filter({ hasText: 'Birim maliyet anlaşılmadı' })).toBeVisible();
  } finally {
    await buyer.context().close();
  }
  expect(await data(await page.request.get(`/api/v1/purchase-orders?supplierId=${f.supplier.id}`))).toEqual([]);
});

test('replenishment suggestion becomes a draft transfer between real warehouses', async ({ page }) => {
  const f = await fixtures(page.request);
  const variant = await freshVariant(page.request, f, 10);

  await page.goto('/replenishment');
  await expect(page.getByLabel(`Seç: ${variant.variantSku}`)).toBeChecked();
  const dialog = page.waitForEvent('dialog');
  // The alert blocks the click until it is handled, so the click is not awaited first.
  const click = page.getByRole('button', { name: /Transfer Taslağı Oluştur/ }).click();
  const message = await dialog;
  const documentNo = message.message().match(/Evrak No: ([^)]+)\)/)?.[1];
  await message.accept();
  await click;

  const movements = await data(await page.request.get(`/api/v1/stock/movements?documentNo=${documentNo}`));
  const line = movements[0].items.find((i: any) => i.variantId === variant.id);
  expect(line.quantity).toBe(10);
  expect(movements[0].sourceWarehouseId).toBe(f.warehouse.id);
  expect(movements[0].targetWarehouseId).toBe(f.store.id);
});

test('purchasing lists stay empty when the API has no records', async ({ page }) => {
  await page.route(/\/api\/v1\/(purchase-orders|goods-receipts|invoices|supplier-returns)$/, (route) =>
    route.fulfill({ json: { success: true, data: [] } })
  );
  for (const path of ['/purchase-orders', '/goods-receipts', '/invoices', '/supplier-returns']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Kayıt Bulunamadı')).toBeVisible();
    await expect(page.getByText('ZARA')).toHaveCount(0);
  }
});

// Intent (the ask): every money box saves an amount typed with a decimal comma, such as "152,50", as 152,50 or
// refuses it, and never saves 15250. A number box in an English-language browser reads those keys as 15250, so
// these tests run in one and type key by key.
test.describe('money boxes typed with a decimal comma in an English-language browser', () => {
  test.use({ locale: 'en-US' });

  test('purchase order wizard saves the unit cost and line discount as typed and refuses a grouped cost', async ({ page }) => {
    const f = await fixtures(page.request);
    await page.goto('/purchase-orders');
    await page.getByRole('button', { name: 'Yeni Sipariş Oluştur' }).click();
    await page.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
    await next(page, 1);
    await page.getByLabel('Teslim Edilecek Depo').selectOption(f.warehouse.id);
    await next(page, 1);
    await page.getByLabel('Listeden ürün ekle').selectOption(f.variant.id);
    await next(page, 1);
    const cost = page.getByLabel(`Birim Maliyet (₺): ${SKU}`);
    await cost.fill('');
    await cost.pressSequentially('1.234,50');
    await next(page, 2);
    await page.getByRole('button', { name: 'Siparişi Kaydet' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Birim maliyet anlaşılmadı' })).toBeVisible();
    expect(await data(await page.request.get(`/api/v1/purchase-orders?supplierId=${f.supplier.id}`))).toEqual([]);

    await page.getByRole('button', { name: '← Geri' }).click();
    await page.getByRole('button', { name: '← Geri' }).click();
    await cost.fill('');
    await cost.pressSequentially('152,50');
    await next(page, 1);
    const discount = page.getByLabel(`Satır İskontosu (₺): ${SKU}`);
    await discount.fill('');
    await discount.pressSequentially('12,50');
    await next(page, 1);
    await page.getByRole('button', { name: 'Siparişi Kaydet' }).click();

    await expect(page.getByRole('row').filter({ hasText: f.supplier.company })).toContainText('Taslak');
    const [order] = await data(await page.request.get(`/api/v1/purchase-orders?supplierId=${f.supplier.id}`));
    expect(order.items.map((i: any) => [Number(i.unitCost), Number(i.discountAmount)])).toEqual([[152.5, 12.5]]);
  });

  test('invoice wizard saves the unit price and line discount as typed', async ({ page }) => {
    const f = await fixtures(page.request);
    const order = await approvedOrder(page.request, f);
    const receipt = await completedReceipt(page.request, f, order);

    const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
    const price = page.getByLabel(/^Birim Fiyat \(₺\):/);
    await price.fill('');
    await price.pressSequentially('152,50');
    await page.getByRole('button', { name: /^İskonto ekle:/ }).click();
    await lineDiscount(page).fill('');
    await lineDiscount(page).pressSequentially('12,50');
    await next(page, 1);
    await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

    await expect(page.getByRole('row').filter({ hasText: invoiceNumber })).toBeVisible();
    const stored = await data(await page.request.get(`/api/v1/invoices?supplierId=${f.supplier.id}`));
    const { items } = stored.find((i: any) => i.supplierInvoiceNumber === invoiceNumber);
    expect(items.map((i: any) => [Number(i.unitPrice), Number(i.discountAmount)])).toEqual([[152.5, 12.5]]);
  });

  // The project's decision of 13 December 2026: every price on a supplier's invoice can be entered, below a kuruş too.
  test('invoice wizard works out the line from a unit price below a kuruş, as typed', async ({ page }) => {
    const f = await fixtures(page.request);
    const order = await approvedOrder(page.request, f);
    const receipt = await completedReceipt(page.request, f, order);

    const invoiceNumber = await invoiceWizardAtLines(page, receipt.id);
    const price = page.getByLabel(/^Birim Fiyat \(₺\):/);
    await price.fill('');
    await price.pressSequentially('2,125');
    await next(page, 1);
    await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

    await expect(page.getByRole('row').filter({ hasText: invoiceNumber })).toBeVisible();
    const stored = await data(await page.request.get(`/api/v1/invoices?supplierId=${f.supplier.id}`));
    const { items } = stored.find((i: any) => i.supplierInvoiceNumber === invoiceNumber);
    // 10 received at 2,125 is 21,25 before VAT, 4,25 VAT at 20 %; a price rounded to 2,13 would give 4,26 and 25,56.
    expect(items.map((i: any) => [Number(i.vatAmount), Number(i.lineTotal)])).toEqual([[4.25, 25.5]]);
  });

  test('supplier return wizard saves the unit cost as typed', async ({ page }) => {
    const f = await fixtures(page.request);
    await page.goto('/supplier-returns');
    await page.getByRole('button', { name: 'Yeni İade Kaydı Oluştur' }).click();
    await page.getByLabel('Tedarikçi Firma').selectOption(f.supplier.id);
    await page.getByLabel('Çıkış Deposu').selectOption(f.warehouse.id);
    await page.getByLabel('İade Gerekçesi').fill('Dikiş hatası');
    await next(page, 1);
    await page.getByLabel('Stoktan ürün ekle').selectOption(`${f.variant.id}:${f.location.id}`);
    const cost = page.getByLabel(/^Birim Maliyet:/);
    await cost.fill('');
    await cost.pressSequentially('152,50');
    await next(page, 1);
    await page.getByRole('button', { name: 'İade Taslağını Kaydet' }).click();

    await expect(page.getByRole('row').filter({ hasText: f.supplier.company })).toContainText('Taslak');
    const returns = await data(await page.request.get(`/api/v1/supplier-returns?supplierId=${f.supplier.id}`));
    expect(returns.map((r: any) => r.items.map((i: any) => Number(i.unitCostSnapshot)))).toEqual([[152.5]]);
  });
});

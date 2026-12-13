// Intent: the purchasing screens create real records through the existing APIs and never show sample rows.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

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

async function approvedOrder(api: APIRequestContext, f: Awaited<ReturnType<typeof fixtures>>) {
  const order = await data(
    await api.post('/api/v1/purchase-orders', {
      data: {
        supplierId: f.supplier.id,
        warehouseId: f.warehouse.id,
        items: [{ variantId: f.variant.id, orderedQuantity: 10, unitCost: 180 }],
      },
    })
  );
  await data(await api.post(`/api/v1/purchase-orders/${order.id}/approve`));
  return order;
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

const next = async (page: Page, times: number) => {
  for (let i = 0; i < times; i++) await page.getByRole('button', { name: 'İleri →' }).click();
};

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
  await expect(row).toContainText('DRAFT');
  await expect(row).toContainText('2.160,00');
});

test('goods receipt wizard posts sound and damaged units to stock and updates the order', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f);
  const before = await stockOnShelf(page.request, f.location.id);

  await page.goto('/goods-receipts');
  await page.getByRole('button', { name: 'Yeni Mal Kabul Başlat' }).click();
  await page.getByLabel('Satın Alma Siparişi (PO)').selectOption(order.id);
  await next(page, 1);
  const deliveryNote = `IRS-${unique()}`;
  await page.getByLabel('Tedarikçi İrsaliye Numarası').fill(deliveryNote);
  await next(page, 2);
  await page.getByLabel(/^Sağlam Kabul:/).fill('4');
  await page.getByLabel(/^Hasarlı Kabul:/).fill('1');
  await next(page, 1);
  await page.getByLabel('Sağlam Ürün Yerleştirilecek Raf').selectOption(f.location.id);
  await page.getByLabel('Hasarlı Ürün Karantina Lokasyonu').selectOption(f.location.id);
  await next(page, 1);
  await page.getByRole('button', { name: 'Kesinleştir ve Stoklara Aktar' }).click();

  await expect(page.getByRole('row').filter({ hasText: deliveryNote })).toContainText('COMPLETED');
  expect(await stockOnShelf(page.request, f.location.id)).toBe(before + 5);
  const orders = await data(await page.request.get('/api/v1/purchase-orders'));
  expect(orders.find((o: any) => o.id === order.id).status).toBe('PARTIALLY_RECEIVED');
});

test('invoice wizard records the invoice of a goods receipt and matches it', async ({ page }) => {
  const f = await fixtures(page.request);
  const order = await approvedOrder(page.request, f);
  const receipt = await data(
    await page.request.post('/api/v1/goods-receipts', {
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
            deliveredQuantity: 10,
            acceptedQuantity: 10,
            unitCostSnapshot: 180,
          },
        ],
      },
    })
  );
  await data(
    await page.request.post(`/api/v1/goods-receipts/${receipt.id}/complete`, {
      headers: { 'x-idempotency-key': `E2E-${receipt.id}` },
    })
  );

  await page.goto('/invoices');
  await page.getByRole('button', { name: 'Yeni Fatura Kaydet' }).click();
  await page.getByLabel('Tamamlanmış Mal Kabul').selectOption(receipt.id);
  await next(page, 1);
  const invoiceNumber = `FAT-${unique()}`;
  await page.getByLabel('Fatura Numarası').fill(invoiceNumber);
  await next(page, 2);
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();

  const row = page.getByRole('row').filter({ hasText: invoiceNumber });
  await expect(row).toContainText('MATCHED');
  await expect(row).toContainText('2.160,00');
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
  await expect(row).toContainText('DRAFT');
  await row.getByRole('button', { name: 'İadeyi Tamamla' }).click();
  await expect(row).toContainText('COMPLETED');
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

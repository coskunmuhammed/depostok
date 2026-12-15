// Intent: each depot screen shows the signed-in tenant's records from the
// database, its save buttons reach the server, and an empty database shows an empty state, not sample rows.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import { requireEnv } from '../support/env';

const prisma = new PrismaClient();
const run = Date.now().toString(36).toUpperCase();

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function tenantId() {
  return (await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } })).id;
}

/**
 * A warehouse of its own, so a test's count and transfer see only the stock it put there.
 * `name` must sort after the seeded "Didim Ana Depo": the replenishment page takes the first main
 * warehouse by name as its transfer source, and purchasing.spec.ts expects that source to be the seeded one.
 */
async function makeWarehouse(name: string, shelves: string[]) {
  const tenant = await tenantId();
  const branch = await prisma.branch.findFirstOrThrow({ where: { tenantId: tenant } });
  return prisma.warehouse.create({
    data: {
      tenantId: tenant,
      branchId: branch.id,
      name: `${name} ${run}`,
      code: `${name}-${run}`.toUpperCase(),
      locations: {
        create: shelves.map((code) => ({
          tenantId: tenant,
          zone: code[0],
          aisle: '01',
          rack: '01',
          shelf: '01',
          code,
          barcode: `LOC-${code}-${name}-${run}`,
        })),
      },
    },
    include: { locations: { orderBy: { code: 'asc' } } },
  });
}

/** One product with one variant, created through the app's own routes, holding `quantity` on a shelf. */
async function makeStock(request: APIRequestContext, name: string, locationId: string, quantity: number) {
  const sku = `${name}-${run}`.toUpperCase();
  const product = await (await request.post('/api/product', {
    data: { name: `Keten Gömlek ${name} ${run}`, mainSku: sku, purchasePrice: 200, salePrice: 500 },
  })).json();
  const variants = await (await request.post('/api/product/generate-variants', {
    data: { productId: product.data.id, sizes: ['M'], colors: ['Beyaz'] },
  })).json();
  const variant = variants.data[0];
  const adjusted = await request.post('/api/v1/stock/adjust', {
    data: { variantId: variant.id, locationId, adjustmentType: 'MANUAL_INCREASE', quantity, reason: 'Açılış stoğu' },
  });
  expect(adjusted.ok()).toBeTruthy();
  const barcode = await prisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } });
  return { product: product.data, variant, barcode: barcode.code, name: product.data.name as string };
}

const stockAt = async (variantId: string, locationId: string) =>
  (await prisma.stockBalance.findUnique({ where: { locationId_variantId: { locationId, variantId } } }))?.quantity ?? 0;

async function search(page: Page, term: string) {
  const box = page.getByPlaceholder(/\(Enter\)/);
  await box.fill(term);
  await box.press('Enter');
}

/** The whole text of the physical stock tile, so that 0 does not also match 10 or 250. */
const tileWith = (value: string) =>
  new RegExp(`^Toplam Fiziksel Stok\\s*${value.replace(/\./g, '\\.')}\\s*Tüm Depolar`);

/** A user of a role holding only `codes`, so without COST_VIEW, who signs in with the seed password. */
async function userWithoutCostView(name: string, codes: string[]) {
  const tenant = await tenantId();
  const email = `${name.toLowerCase()}-${run.toLowerCase()}@example.com`;
  const password = requireEnv('ADMIN_SEED_PASSWORD');
  const role = await prisma.role.create({
    data: {
      tenantId: tenant,
      name: `${name}-${run}`,
      rolePermissions: {
        create: (await prisma.permission.findMany({ where: { code: { in: codes } } })).map((p) => ({ permissionId: p.id })),
      },
    },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant,
      name: `Ece ${name}`,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: false,
      userRoles: { create: { roleId: role.id } },
    },
  });
  return { email, password, user };
}

test('dashboard shows the signed-in tenant totals', async ({ page }) => {
  const total = await prisma.stockBalance.aggregate({
    where: { tenantId: await tenantId(), variant: { product: { isDeleted: false } } },
    _sum: { quantity: true },
  });
  expect(total._sum.quantity).toBeGreaterThan(0);

  await page.goto('/');
  const card = page.getByRole('link', { name: /Toplam Fiziksel Stok/ });
  await expect(card).toHaveText(tileWith(new Intl.NumberFormat('tr-TR').format(total._sum.quantity!)));
});

test('products: a new product with generated variants is saved', async ({ page }) => {
  const name = `Pamuk Sweatshirt ${run}`;
  await page.goto('/products');
  await page.getByRole('button', { name: 'Yeni Ürün Oluştur' }).click();
  await page.getByLabel('Ürün adı').fill(name);
  await page.getByLabel('Stok kodu (SKU)').fill(`SWT-${run}`);
  await page.getByLabel('Alış fiyatı (TL)').fill('240');
  await page.getByLabel('Satış fiyatı (TL)').fill('690');
  await page.getByLabel('Bedenler (virgülle)').fill('S, M');
  await page.getByLabel('Renkler (virgülle)').fill('Gri, Haki');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(page.getByLabel('Ürün adı')).toBeHidden();

  await page.reload();
  await search(page, name);
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toContainText('4 Varyant');
  await row.getByRole('button', { name: 'Detay' }).click();
  await expect(page.getByRole('cell', { name: /0 Adet/ })).toHaveCount(4);
});

test('stock control: a manual decrease is booked and shows in the history', async ({ page, request }) => {
  const warehouse = await makeWarehouse('STOK', ['A-01-01-01']);
  const shelf = warehouse.locations[0].id;
  const stock = await makeStock(request, 'STK', shelf, 12);

  await page.goto('/stock-control');
  await search(page, stock.variant.variantSku);
  await page.getByTitle('Manuel Stok Düzeltme').click();
  await page.getByLabel('Düzeltme Türü').selectOption('MANUAL_DECREASE');
  await page.getByLabel('Adet').fill('50');
  await page.getByLabel('Açıklama / Sebep').fill('Rafta yırtık ürün ayrıldı');
  await page.getByRole('button', { name: 'Düzeltmeyi Kaydet' }).click();
  await expect(page.getByText('Yetersiz stok')).toBeVisible();
  expect(await stockAt(stock.variant.id, shelf)).toBe(12);

  await page.getByLabel('Adet').fill('2');
  await page.getByRole('button', { name: 'Düzeltmeyi Kaydet' }).click();
  await expect(page.getByRole('button', { name: 'Düzeltmeyi Kaydet' })).toBeHidden();
  expect(await stockAt(stock.variant.id, shelf)).toBe(10);

  // A drawer opened from a scrolled page must still cover the screen, not stay with the top of the page.
  await page.evaluate(() => window.scrollTo(0, 250));
  await page.getByTitle('Hareket Geçmişi').click();
  await expect(page.getByRole('heading', { name: /Hareket Geçmişi/ })).toBeInViewport();
  await expect(page.getByText('-2 Adet (Manuel Azalış)')).toBeInViewport();
});

test('counts: a counted and approved session sets the stock to what was counted', async ({ page, request }) => {
  const warehouse = await makeWarehouse('SAYIM', ['C-01-01-01']);
  const shelf = warehouse.locations[0].id;
  const stock = await makeStock(request, 'CNT', shelf, 9);

  await page.goto('/counts');
  await page.getByRole('button', { name: 'Yeni Sayım Başlat' }).click();
  await page.getByLabel('Depo').selectOption(warehouse.id);
  await page.getByRole('button', { name: 'Sayımı Başlat' }).click();

  const input = page.getByLabel(`${stock.variant.variantSku} C-01-01-01 sayılan`);
  await expect(input).toBeVisible();
  // Blind by default: the counter is not told what the system expects.
  await expect(page.getByRole('cell', { name: '***' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Sayımı Tamamla' }).click();
  await expect(page.getByText('1 satır henüz sayılmadı')).toBeVisible();

  await input.fill('7');
  await page.getByRole('button', { name: 'Sayımı Tamamla' }).click();
  await page.getByRole('button', { name: 'Sayım Farklarını Onayla & Düzelt' }).click();
  await expect(page.getByText('Sayım farkları onaylandı')).toBeVisible();
  expect(await stockAt(stock.variant.id, shelf)).toBe(7);
});

test('transfers: the wizard moves scanned stock to the target shelf', async ({ page, request }) => {
  const source = await makeWarehouse('KAYNAK', ['A-01-01-01']);
  const target = await makeWarehouse('HEDEF', ['B-01-01-01']);
  const stock = await makeStock(request, 'TRF', source.locations[0].id, 8);

  await page.goto('/transfers');
  await page.getByRole('button', { name: 'Yeni Transfer Oluştur' }).click();
  const next = page.getByRole('button', { name: 'İleri' });
  await page.getByRole('combobox').last().selectOption(source.id);
  await next.click();
  await page.getByRole('combobox').last().selectOption(target.id);
  await next.click();
  const scan = page.getByPlaceholder(/Barkod okutun/);
  await scan.fill(stock.barcode);
  await scan.press('Enter');
  await next.click();
  await page.getByRole('spinbutton').fill('20');
  await next.click();
  await expect(page.getByText('1 ile 8 arasında')).toBeVisible();
  await page.getByRole('spinbutton').fill('3');
  await next.click();
  await page.getByRole('combobox').last().selectOption(target.locations[0].id);
  await next.click();
  await page.getByRole('button', { name: 'Transferi Başlat' }).click();
  await expect(page.getByRole('button', { name: 'Transferi Başlat' })).toBeHidden();

  expect(await stockAt(stock.variant.id, source.locations[0].id)).toBe(5);
  expect(await stockAt(stock.variant.id, target.locations[0].id)).toBe(3);
  await search(page, source.name);
  await expect(page.getByRole('row', { name: new RegExp(source.name) })).toContainText('3 Adet');
});

test('reports: valuation shows database stock and the CSV carries it', async ({ page, request }) => {
  const warehouse = await makeWarehouse('RAPOR', ['R-01-01-01']);
  const stock = await makeStock(request, 'RPR', warehouse.locations[0].id, 6);

  await page.goto('/reports');
  await search(page, stock.variant.variantSku);
  // 6 pieces bought at 200 and sold at 500.
  const row = page.getByRole('row', { name: new RegExp(stock.variant.variantSku) });
  await expect(row).toContainText('1.200,00');
  await expect(row).toContainText('3.000,00');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Stok Değerleme CSV İndir' }).click();
  const csv = fs.readFileSync(await (await download).path(), 'utf8');
  expect(csv).toContain(`"${stock.variant.variantSku}"`);
  expect(csv).toContain('"1200,00"');

  await page.getByRole('button', { name: 'Stok Hareket Raporları' }).click();
  await expect(page.getByRole('row', { name: /Manuel Artış/ }).first()).toBeVisible();
});

// Intent: a user without COST_VIEW is shown no product purchase price or variant cost price.
test('reports: a user without cost view sees no purchase or cost price on the valuation screen or in its CSV', async ({
  browser,
  baseURL,
  request,
}) => {
  const warehouse = await makeWarehouse('MALIYET', ['C-01-01-01']);
  const stock = await makeStock(request, 'MLY', warehouse.locations[0].id, 6);
  const { email, password, user } = await userWithoutCostView('RAPOR', ['REPORT_VIEW', 'REPORT_EXPORT', 'STOCK_VIEW']);

  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();
    const page = await context.newPage();
    await page.goto('/reports');
    await expect(page.getByText(/yalnızca "Maliyet görme" yetkisi olan kullanıcıya görünür/)).toBeVisible();
    await search(page, stock.variant.variantSku);
    // 6 pieces sold at 500; the 200 they were bought at, and its 1.200 total, stay hidden.
    const row = page.getByRole('row', { name: new RegExp(stock.variant.variantSku) });
    await expect(row).toContainText('3.000,00');
    await expect(row).not.toContainText('200,00');
    await expect(page.getByRole('columnheader', { name: /Alış Maliyeti|Toplam Stok Maliyeti|Marj/ })).toHaveCount(0);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Stok Değerleme CSV İndir' }).click();
    const csv = fs.readFileSync(await (await download).path(), 'utf8');
    expect(csv).toContain(`"${stock.variant.variantSku}"`);
    expect(csv).not.toContain('Maliyet');
    expect(csv).not.toContain('"200,00"');
    expect(csv).not.toContain('"1200,00"');
  } finally {
    await context.close();
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
  }
});

// Intent: a user without COST_VIEW is shown no stock cost total, cost distribution or gross margin, and the home page
// shows the potential sale value in place of the stock cost (decided 15 December 2026, see docs/KARARLAR.md).
test('dashboard and performance: stock cost and gross margin show only to a user with cost view', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  await makeSale(request, 'MARJ', [{ paymentType: 'CASH', amount: 500 }]);
  const stockCost = (p: Page) => p.getByRole('link', { name: /Toplam Stok Maliyeti/ });
  const saleValue = (p: Page) => p.getByRole('link', { name: /Potansiyel Satış Değeri/ });
  const performance = async (p: Page) => {
    await p.goto('/reports');
    await p.getByRole('button', { name: 'Performans & Analiz' }).click();
    await expect(p.getByText('Net Satış (30 gün)')).toBeVisible();
  };

  await page.goto('/');
  await expect(stockCost(page)).toBeVisible();
  await expect(saleValue(page)).toHaveCount(0);
  await performance(page);
  await expect(page.getByText('Brüt Marj', { exact: true })).toBeVisible();

  const { email, password, user } = await userWithoutCostView('MARJ', ['STOCK_VIEW', 'REPORT_VIEW', 'RETAIL_ANALYTICS_VIEW']);
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();
    const own = await context.newPage();
    await own.goto('/');
    await expect(saleValue(own)).toBeVisible();
    await expect(stockCost(own)).toHaveCount(0);
    await expect(own.getByText('Kategori bazlı stok maliyeti yalnızca "Maliyet görme" yetkisi olan kullanıcıya görünür.')).toBeVisible();
    await performance(own);
    await expect(own.getByText('Brüt Marj', { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
  }
});

test('notifications: database notifications are listed and stay read', async ({ page }) => {
  const title = `Kritik stok: Keten Gömlek ${run}`;
  const notification = await prisma.notification.create({
    data: {
      tenantId: await tenantId(),
      type: 'CRITICAL_STOCK',
      severity: 'WARNING',
      title,
      message: 'Beyaz M beden stoğu 3 adede düştü.',
      entityType: 'ProductVariant',
    },
  });

  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.getByRole('button', { name: 'Tümünü Okundu Yap' }).click();
  await expect(page.getByRole('button', { name: /Okunmamış \(0\)/ })).toBeVisible();
  const saved = await prisma.notification.findUniqueOrThrow({ where: { id: notification.id } });
  expect(saved.isRead).toBe(true);
});

test('mobile drafts: sending and deleting a draft changes it on the server', async ({ page, request }) => {
  const warehouse = await makeWarehouse('TASLAK', ['T-01-01-01', 'T-01-01-02']);
  const stock = await makeStock(request, 'DRF', warehouse.locations[0].id, 1);
  const session = (await (await request.post('/api/v1/count-sessions', { data: { warehouseId: warehouse.id } })).json()).data;
  // A count draft holds one shelf of a running count session.
  const makeDraft = async (shelf: string) => {
    const draft = await (await request.post('/api/v1/mobile/drafts', {
      data: { action: 'CREATE_DRAFT', type: 'COUNT', countSessionId: session.id, shelf },
    })).json();
    await request.post('/api/v1/mobile/drafts', { data: { action: 'ADD_SCAN', draftId: draft.data.id, barcode: stock.barcode } });
    return draft.data as { id: string; draftNumber: string };
  };
  const sent = await makeDraft('T-01-01-01');
  const deleted = await makeDraft('T-01-01-02');
  const status = async (id: string) => (await prisma.operationDraft.findUniqueOrThrow({ where: { id } })).status;
  const card = (number: string) => page.locator('div.rounded-2xl').filter({ has: page.getByRole('heading', { name: number }) });

  await page.goto('/mobile/drafts');
  await expect(card(sent.draftNumber)).toContainText(`Sayım ${session.sessionNumber} · Raf T-01-01-01`);
  await card(sent.draftNumber).getByRole('button', { name: 'Eşitle' }).click();
  await expect(page.getByText(`T-01-01-01 rafındaki 1 okutma ${session.sessionNumber} sayımına işlendi`)).toBeVisible();
  await expect(card(sent.draftNumber)).toHaveCount(0);
  expect(await status(sent.id)).toBe('SYNCED');
  const line = await prisma.countItem.findFirstOrThrow({
    where: { sessionId: session.id, locationId: warehouse.locations[0].id, variantId: stock.variant.id },
  });
  expect(line.countedQuantity).toBe(1);

  await card(deleted.draftNumber).getByTitle('Sil').click();
  await expect(card(deleted.draftNumber)).toHaveCount(0);
  expect(await status(deleted.id)).toBe('CANCELLED');
});

// Intent: a transfer made on the handheld terminal moves the stock between the two shelves it names;
// before, the server refused the request the screen sent and nothing moved.
test('mobile transfer: a shelf transfer on the handheld moves the stock', async ({ page, request }) => {
  const source = await makeWarehouse('MOBKAYNAK', ['A-01-01-01']);
  const target = await makeWarehouse('MOBHEDEF', ['B-01-01-01']);
  const stock = await makeStock(request, 'MTR', source.locations[0].id, 8);

  await page.goto('/mobile/transfer');
  await page.getByPlaceholder('Raf barkodunu okutun veya yazın...').fill(source.locations[0].barcode!);
  await page.getByRole('button', { name: /Sonraki Adım/ }).click();
  await page.getByPlaceholder('Ürün barkodunu okutun...').fill('8690000000000');
  await page.getByRole('spinbutton').fill('3');
  await page.getByRole('button', { name: /Hedef Raf Okut/ }).click();
  await page.getByPlaceholder('Hedef raf okutun...').fill(target.locations[0].barcode!);
  await page.getByRole('button', { name: /Transferi Onayla/ }).click();
  await expect(page.getByText("'8690000000000' barkodlu ürün bulunamadı.")).toBeVisible();
  expect(await stockAt(stock.variant.id, source.locations[0].id)).toBe(8);

  await page.getByRole('button', { name: '← Geri' }).click();
  await page.getByPlaceholder('Ürün barkodunu okutun...').fill(stock.barcode);
  await page.getByRole('button', { name: /Hedef Raf Okut/ }).click();
  await page.getByRole('button', { name: /Transferi Onayla/ }).click();
  await expect(page.getByText('TRANSFER TAMAMLANDI!')).toBeVisible();
  await expect(page.getByText(/3 adet A-01-01-01 \(MOBKAYNAK .*\) rafından B-01-01-01 \(MOBHEDEF .*\) rafına taşındı/)).toBeVisible();
  expect(await stockAt(stock.variant.id, source.locations[0].id)).toBe(5);
  expect(await stockAt(stock.variant.id, target.locations[0].id)).toBe(3);
});

// Intent: count scans made on the handheld terminal are recorded into a count session, and its undo
// takes back the last scan on the server. Before, saved scans reached no session and undo only
// changed the list on screen, removing the wrong line. A product scanned right after the shelf's
// barcode, while the shelf is still opening, counts on that shelf rather than being read as a shelf.
test('mobile count: a counter\'s shelf scans are recorded into the count session, less the undone scan', async ({ browser, baseURL, request }) => {
  const warehouse = await makeWarehouse('MOBSAYIM', ['S-01-01-01']);
  const shelf = warehouse.locations[0];
  const shirt = await makeStock(request, 'MSG', shelf.id, 5);
  const trousers = await makeStock(request, 'MSP', shelf.id, 3);
  const session = (await (await request.post('/api/v1/count-sessions', { data: { warehouseId: warehouse.id } })).json()).data;

  // A counter, whose role may scan for a count but not receive stock.
  const tenant = await tenantId();
  const email = `sayim-${run.toLowerCase()}@example.com`;
  const password = requireEnv('ADMIN_SEED_PASSWORD');
  const role = await prisma.role.findUniqueOrThrow({ where: { tenantId_name: { tenantId: tenant, name: 'COUNT_STAFF' } } });
  const counter = await prisma.user.create({
    data: {
      tenantId: tenant,
      name: 'Ece Demir',
      email,
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: false,
      userRoles: { create: { roleId: role.id } },
    },
  });
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();
    const page = await context.newPage();
    const scan = async (code: string) => {
      await page.keyboard.type(code);
      await page.keyboard.press('Enter');
    };

    await page.goto('/mobile/count');
    await page.getByLabel('Sayım oturumu').selectOption(session.id);
    await page.getByRole('heading', { name: 'Mobil Stok Sayımı' }).click();
    await scan(shelf.barcode!);
    await scan(shirt.barcode);
    await scan(shirt.barcode);
    await scan(trousers.barcode);
    await expect(page.getByText(`${session.sessionNumber} · Raf S-01-01-01`)).toBeVisible();
    const lines = page.getByText(/^869/);
    await expect(lines).toHaveText([trousers.barcode, shirt.barcode]);
    await page.getByRole('button', { name: 'Geri Al' }).click();
    await expect(page.getByText(`Son okutma geri alındı: ${trousers.barcode}`)).toBeVisible();
    await expect(lines).toHaveText([shirt.barcode]);

    await page.getByRole('button', { name: 'Rafı Kaydet' }).click();
    await expect(page.getByText(`S-01-01-01 rafındaki 2 okutma ${session.sessionNumber} sayımına işlendi`)).toBeVisible();
  } finally {
    await context.close();
    await prisma.user.update({ where: { id: counter.id }, data: { status: 'INACTIVE' } });
  }

  const line = (variantId: string) =>
    prisma.countItem.findFirstOrThrow({ where: { sessionId: session.id, locationId: shelf.id, variantId } });
  expect(await line(shirt.variant.id)).toMatchObject({ expectedQuantity: 5, countedQuantity: 2, scannedByUserId: counter.id });
  expect(await line(trousers.variant.id)).toMatchObject({ countedQuantity: 0, scannedByUserId: null });
  expect(await stockAt(shirt.variant.id, shelf.id)).toBe(5);
});

// Intent: the panel is in Turkish, so the dashboard names recent stock movements by their Turkish type.
test('dashboard: recent stock movements are named in Turkish', async ({ page, request }) => {
  const warehouse = await makeWarehouse('PANO', ['A-01-01-01']);
  await makeStock(request, 'PANO', warehouse.locations[0].id, 4);

  await page.goto('/');
  await expect(page.getByText('Stok Hareketi: Manuel Artış').first()).toBeVisible();
  await expect(page.getByText('MANUEL DÜZELTME (Manuel Artış): Açılış stoğu').first()).toBeVisible();
});

// Intent: the panel is in Turkish, so the product card names its recorded actions in Turkish.
test('products: the audit tab names recorded actions in Turkish', async ({ page, request }) => {
  const stock = await makeStock(request, 'DNTM', (await makeWarehouse('KAYIT', ['D-01-01-01'])).locations[0].id, 2);

  await page.goto('/products');
  await search(page, stock.name);
  await page.getByRole('row', { name: new RegExp(stock.name) }).getByRole('button', { name: 'Detay' }).click();
  await page.getByRole('button', { name: 'Denetim Kayıtları' }).click();
  await expect(page.getByText('Ürün Oluşturuldu')).toBeVisible();
  await expect(page.getByText('PRODUCT_CREATE')).toHaveCount(0);
});

/** A completed sale on KASA-01 of one item from makeStock, which prices it at 500, paid as `payments` says. */
async function makeSale(request: APIRequestContext, name: string, payments: { paymentType: string; amount: number }[]) {
  const body = async (response: Awaited<ReturnType<APIRequestContext['get']>>) => {
    const json: any = await response.json();
    expect(json.success, JSON.stringify(json)).toBe(true);
    return json.data;
  };
  const register = (await body(await request.get('/api/v1/registers'))).find((r: any) => r.code === 'KASA-01');
  const stock = await makeStock(request, name, register.defaultLocationId, 1);
  const session =
    (await (await request.get(`/api/v1/registers/${register.id}/sessions/active`)).json()).data ??
    (await body(await request.post(`/api/v1/registers/${register.id}/open`, { data: { openingCash: 500 } })));
  return body(
    await request.post('/api/v1/sales/complete', {
      headers: { 'x-idempotency-key': `E2E-${name}-${run}` },
      data: { registerId: register.id, registerSessionId: session.id, items: [{ variantId: stock.variant.id, quantity: 1 }], payments },
    })
  );
}

// Intent: the panel is in Turkish, so the sales list names how a sale was paid in Turkish.
test('sales: the list names the payment types of a sale in Turkish', async ({ page, request }) => {
  const sale = await makeSale(request, 'SATIS', [
    { paymentType: 'CREDIT_CARD', amount: 200 },
    { paymentType: 'CASH', amount: 300 },
  ]);

  await page.goto('/sales');
  const row = page.getByRole('row').filter({ hasText: sale.saleNumber });
  await expect(row).toContainText('Kredi Kartı');
  await expect(row).not.toContainText('CREDIT_CARD');
  await expect(row).not.toContainText('CASH');
});

// Intent: the panel is in Turkish, so the sale detail lists its audit trail under a Turkish heading, not "Audit Log".
test('sales: the sale detail shows its audit trail under a Turkish heading', async ({ page, request }) => {
  const sale = await makeSale(request, 'DETAY', [{ paymentType: 'CASH', amount: 500 }]);

  await page.goto('/sales');
  await page.getByRole('row').filter({ hasText: sale.saleNumber }).getByTitle('Detay Görüntüle').click();
  await expect(page.getByText('Satış Detayları ve Denetim Kayıtları')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Denetim Kayıtları', exact: true })).toBeVisible();
  await expect(page.getByText(/Audit Log/i)).toHaveCount(0);
});

test('an empty tenant sees empty states and its own name, not another tenant or sample rows', async ({ browser, baseURL }) => {
  const name = `Boş Mağaza ${run}`;
  const email = `bos-${run.toLowerCase()}@example.com`;
  const password = requireEnv('ADMIN_SEED_PASSWORD');
  const tenant = await prisma.tenant.create({ data: { name, code: `BOS-${run}` } });
  const role = await prisma.role.create({ data: { tenantId: tenant.id, name: 'ADMIN' } });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: 'Deniz Yılmaz',
      email,
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: false,
      userRoles: { create: { roleId: role.id } },
    },
  });
  const permissions = await prisma.permission.findMany();
  await prisma.rolePermission.createMany({ data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })) });

  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();
    const page = await context.newPage();

    await page.goto('/');
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByRole('link', { name: /Toplam Fiziksel Stok/ })).toHaveText(tileWith('0'));

    for (const path of ['/products', '/stock-control', '/counts', '/transfers']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Kayıt Bulunamadı' }), path).toBeVisible();
    }
    await page.goto('/reports');
    await expect(page.getByRole('heading', { name: 'Henüz stok yok' })).toBeVisible();
    await page.goto('/notifications');
    await expect(page.getByRole('heading', { name: 'Henüz bildirim yok' })).toBeVisible();
    await page.goto('/mobile/drafts');
    await expect(page.getByRole('heading', { name: 'Bekleyen Taslak Yok' })).toBeVisible();
  } finally {
    await context.close();
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
  }
});

// Intent (the ask): the product form's purchase and sale price boxes save "152,50" as 152,50 or refuse the entry,
// and never save 15250, which a number box in an English-language browser made of those keys.
test.describe('product prices typed with a decimal comma in an English-language browser', () => {
  test.use({ locale: 'en-US' });

  test('products: prices typed with a comma are saved as typed, and a grouped price is refused', async ({ page }) => {
    const name = `Keten Ceket ${run}`;
    await page.goto('/products');
    await page.getByRole('button', { name: 'Yeni Ürün Oluştur' }).click();
    await page.getByLabel('Ürün adı').fill(name);
    await page.getByLabel('Stok kodu (SKU)').fill(`CKT-${run}`);
    await page.getByLabel('Alış fiyatı (TL)').pressSequentially('1.234,50');
    await page.getByLabel('Satış fiyatı (TL)').pressSequentially('349,90');
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByText('Alış fiyatı anlaşılmadı.', { exact: false })).toBeVisible();
    expect(await prisma.product.count({ where: { name } })).toBe(0);

    await page.getByLabel('Alış fiyatı (TL)').fill('');
    await page.getByLabel('Alış fiyatı (TL)').pressSequentially('152,50');
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByLabel('Ürün adı')).toBeHidden();
    const product = await prisma.product.findFirstOrThrow({ where: { name } });
    expect([Number(product.purchasePrice), Number(product.salePrice)]).toEqual([152.5, 349.9]);
  });
});

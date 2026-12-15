// Intent (the task's ask): once the cashier changes the till on the till screen, a session or held-sales
// answer still on its way for the till chosen before does not change what the screen shows for the new till,
// and the held sales of the till chosen before are not offered while the new till's are on their way, nor after
// a sale put on hold there just before the change is answered.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const run = Date.now().toString(36).toUpperCase();

test.afterAll(async () => {
  await prisma.$disconnect();
});

/**
 * Two tills of one store of the test's own. The one chosen first has no open session and one sale on hold;
 * the one chosen next has an open session, holds nothing and has ten shirts on its shelf.
 * Their codes sort after the seeded KASA-01, so neither is the till the screen opens on.
 */
async function twoTills(request: APIRequestContext, store: string) {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } });
  const branch = await prisma.branch.findFirstOrThrow({ where: { tenantId: tenant.id } });
  const code = `MAGAZA-${store}-${run}`;
  const warehouse = await prisma.warehouse.create({
    data: {
      tenantId: tenant.id, branchId: branch.id, name: `Mağaza ${code}`, code, type: 'STORE',
      locations: { create: [{ tenantId: tenant.id, zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01', barcode: `LOC-${code}` }] },
    },
    include: { locations: true },
  });
  const shelfId = warehouse.locations[0].id;
  const till = (name: string) =>
    prisma.cashRegister.create({
      data: { tenantId: tenant.id, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: shelfId, code: `KASA-${name}-${store}-${run}`, name: `Kasa ${name}` },
    });
  const earlier = await till('ESKI');
  const chosen = await till('YENI');

  const productName = `Keten Gömlek ${code}`;
  const product = await (await request.post('/api/product', {
    data: { name: productName, mainSku: code, purchasePrice: 200, salePrice: 500 },
  })).json();
  const variant = (await (await request.post('/api/product/generate-variants', {
    data: { productId: product.data.id, sizes: ['M'], colors: ['Beyaz'] },
  })).json()).data[0];
  const adjusted = await request.post('/api/v1/stock/adjust', {
    data: { variantId: variant.id, locationId: shelfId, adjustmentType: 'MANUAL_INCREASE', quantity: 10, reason: 'Açılış stoğu' },
  });
  expect(adjusted.ok()).toBeTruthy();
  const barcode = (await prisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } })).code;

  const held = await (await request.post('/api/v1/sales', {
    data: { registerId: earlier.id, items: [{ variantId: variant.id, quantity: 1, unitPrice: 500 }] },
  })).json();
  expect(held.success).toBeTruthy();
  const opened = await (await request.post(`/api/v1/registers/${chosen.id}/open`, { data: { openingCash: 500 } })).json();
  expect(opened.success).toBeTruthy();
  return { earlier, chosen, barcode, productName };
}

const sessionOf = (registerId: string) => (url: URL) => url.pathname === `/api/v1/registers/${registerId}/sessions/active`;
const heldSalesOf = (registerId: string) => (url: URL) =>
  url.pathname === '/api/v1/sales' && url.searchParams.get('held') === 'true' && url.searchParams.get('registerId') === registerId;
const answerTo = (page: Page, matches: (url: URL) => boolean) => page.waitForResponse((r) => matches(new URL(r.url())));

/** Keeps the page's request from reaching the server until `release`, which passes on the server's own answer. */
async function holdBack(page: Page, matches: (url: URL) => boolean) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let sent!: () => void;
  const asked = new Promise<void>((resolve) => (sent = resolve));
  await page.route(matches, async (route) => {
    sent();
    await released;
    await route.continue();
  });
  return {
    asked,
    async release() {
      const answered = answerTo(page, matches);
      release();
      await (await answered).finished();
    },
  };
}

/** Opens the till screen once the till it opens on has answered, so that only answers the test holds come late. */
async function openTillScreen(page: Page) {
  const openingSession = page.waitForResponse((r) => /^\/api\/v1\/registers\/[^/]+\/sessions\/active$/.test(new URL(r.url()).pathname));
  await page.goto('/pos');
  await openingSession;
  return page.locator('header select');
}

async function scanShirt(page: Page, barcode: string, productName: string) {
  const box = page.locator('input[data-scanner-capture]');
  await box.fill(barcode);
  await box.press('Enter');
  await expect(page.getByLabel(`Satır indirimi ${productName}`)).toBeVisible();
}

test('late answers for the till chosen before leave the new till open and its held sales its own', async ({ page, request }) => {
  const { earlier, chosen, barcode, productName } = await twoTills(request, 'GEC');
  const lateSession = await holdBack(page, sessionOf(earlier.id));
  const lateHeldSales = await holdBack(page, heldSalesOf(earlier.id));
  const tillSelect = await openTillScreen(page);

  await tillSelect.selectOption(earlier.id);
  await Promise.all([lateSession.asked, lateHeldSales.asked]);

  const chosenAnswers = Promise.all([answerTo(page, sessionOf(chosen.id)), answerTo(page, heldSalesOf(chosen.id))]);
  await tillSelect.selectOption(chosen.id);
  await chosenAnswers;
  await expect(page.getByRole('button', { name: 'Kasa Kapat' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (0)' })).toBeVisible();

  await lateSession.release();
  await lateHeldSales.release();

  // The cashier goes on selling: the scanned line needs a round trip of its own, so it shows only after the
  // page has had the late answers.
  await scanShirt(page, barcode, productName);

  await expect(page.getByText('OTURUM AÇIK')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kasa Kapat' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (0)' })).toBeVisible();
  await expect(page.getByRole('button', { name: /SATIŞI TAMAMLA/ })).toBeEnabled();
});

test('the held sales of the till chosen before are not offered while the new till\'s are on their way', async ({ page, request }) => {
  const { earlier, chosen } = await twoTills(request, 'BEKLEYEN');
  const slowHeldSales = await holdBack(page, heldSalesOf(chosen.id));
  const tillSelect = await openTillScreen(page);

  const earlierHeldSales = answerTo(page, heldSalesOf(earlier.id));
  await tillSelect.selectOption(earlier.id);
  await earlierHeldSales;
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (1)' })).toBeVisible();

  await tillSelect.selectOption(chosen.id);
  await slowHeldSales.asked;
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (0)' })).toBeVisible();
  await slowHeldSales.release();
});

test('a sale put on hold just before the till changes does not bring that till\'s held sales to the new till', async ({ page, request }) => {
  const { earlier, chosen, barcode, productName } = await twoTills(request, 'BEKLET');
  const tillSelect = await openTillScreen(page);
  const earlierAnswers = Promise.all([answerTo(page, sessionOf(earlier.id)), answerTo(page, heldSalesOf(earlier.id))]);
  await tillSelect.selectOption(earlier.id);
  await earlierAnswers;
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (1)' })).toBeVisible();
  await scanShirt(page, barcode, productName);

  const slowHold = await holdBack(page, (url) => url.pathname === '/api/v1/sales' && url.search === '');
  await page.keyboard.press('F8');
  await slowHold.asked;
  const chosenAnswers = Promise.all([answerTo(page, sessionOf(chosen.id)), answerTo(page, heldSalesOf(chosen.id))]);
  await tillSelect.selectOption(chosen.id);
  await chosenAnswers;
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (0)' })).toBeVisible();

  await slowHold.release();
  // The hold's answer empties the cart; a new scan, with a round trip of its own, comes after whatever the
  // page asked once that answer was in.
  await expect(page.getByLabel(`Satır indirimi ${productName}`)).toBeHidden();
  await scanShirt(page, barcode, productName);
  await expect(page.getByRole('button', { name: 'Bekleyen Satışlar (0)' })).toBeVisible();
  expect(await prisma.sale.count({ where: { registerId: earlier.id, status: 'HELD' } })).toBe(2);
});

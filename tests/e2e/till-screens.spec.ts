// Intent (the task's ask): the features that had an API and no screen - drawer cash in and out, the
// end-of-day report and its print, a manager's PIN, movement reversal, customers and groups, price
// lists, gift cards and loyalty points - can each be used from a screen and reach the database.
// Manual stock adjustment already has its screen test in depot-screens.spec.ts.
import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { clickAndAwaitResponse } from '../support/await-response';

const prisma = new PrismaClient();
const run = Date.now().toString(36).toUpperCase();

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function tenantId() {
  return (await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } })).id;
}

/** A till of the test's own in a store of its own, with no session opened yet. */
async function makeRegister(name: string) {
  const tenant = await tenantId();
  const branch = await prisma.branch.findFirstOrThrow({ where: { tenantId: tenant } });
  const code = `${name}-${run}`.toUpperCase();
  const warehouse = await prisma.warehouse.create({
    data: {
      tenantId: tenant, branchId: branch.id, name: `Mağaza ${code}`, code, type: 'STORE',
      locations: { create: [{ tenantId: tenant, zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01', barcode: `LOC-${code}` }] },
    },
    include: { locations: true },
  });
  const locationId = warehouse.locations[0].id;
  const register = await prisma.cashRegister.create({
    data: { tenantId: tenant, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: locationId, code, name: `Kasa ${code}` },
  });
  return { tenant, code, locationId, register };
}

/**
 * A till of the test's own, with an open drawer holding 500 ₺ and ten shirts on its shelf at 500 ₺ or the
 * price given, so that drawer totals and stock hold only what the test did.
 */
async function makeTill(request: APIRequestContext, name: string, salePrice = 500) {
  const { tenant, code, locationId, register } = await makeRegister(name);

  const productName = `Keten Gömlek ${code}`;
  const product = await (await request.post('/api/product', {
    data: { name: productName, mainSku: code, purchasePrice: 200, salePrice },
  })).json();
  const variants = await (await request.post('/api/product/generate-variants', {
    data: { productId: product.data.id, sizes: ['M'], colors: ['Beyaz'] },
  })).json();
  const variant = variants.data[0];
  const adjusted = await request.post('/api/v1/stock/adjust', {
    data: { variantId: variant.id, locationId, adjustmentType: 'MANUAL_INCREASE', quantity: 10, reason: 'Açılış stoğu' },
  });
  expect(adjusted.ok()).toBeTruthy();
  const barcode = (await prisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } })).code;

  const opened = await (await request.post(`/api/v1/registers/${register.id}/open`, { data: { openingCash: 500 } })).json();
  expect(opened.success).toBeTruthy();
  return { tenant, register, locationId, variant, barcode, productName, sessionId: opened.data.id as string };
}

type Till = Awaited<ReturnType<typeof makeTill>>;

async function openTill(page: Page, till: Pick<Till, 'register'>) {
  await page.goto('/pos');
  await page.waitForLoadState('networkidle');
  await clickAndAwaitResponse(page, 'GET', new RegExp(`^/api/v1/registers/${till.register.id}/sessions/active$`), () =>
    page.locator('header select').selectOption(till.register.id).then(() => undefined)
  );
  await expect(page.getByRole('button', { name: 'Kasa Kapat' })).toBeVisible();
}

async function scan(page: Page, till: Till) {
  const box = page.locator('input[data-scanner-capture]');
  await box.fill(till.barcode);
  await clickAndAwaitResponse(page, 'GET', /^\/api\/v1\/pos\/products\/lookup$/, () => box.press('Enter'));
  await expect(page.getByLabel(`Satır indirimi ${till.productName}`)).toBeVisible();
}

const pay = (page: Page) => page.getByRole('button', { name: /SATIŞI TAMAMLA/ }).click();
const confirmPayment = (page: Page) => page.getByRole('button', { name: 'Onayla ve Satışı Tamamla' }).click();
const saleDone = (page: Page) => expect(page.getByRole('heading', { name: /SATIŞ TAMAMLANDI/ })).toBeVisible();

async function chooseCustomer(page: Page, name: string) {
  await page.getByRole('button', { name: 'Müşteri Seç (F7)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Müşteri seç' });
  await dialog.getByLabel('Müşteri ara').fill(name.split(' ').slice(1).join(' '));
  await dialog.getByRole('button', { name: new RegExp(name) }).click();
}

async function paymentsOf(till: Till) {
  const payments = await prisma.payment.findMany({ where: { sale: { registerSessionId: till.sessionId } } });
  return payments.map((p) => [p.paymentType, Number(p.amount)]).sort();
}

/**
 * Saves the movement typed into the drawer dialog. The list reload that follows the save draws it, and the
 * dialog's own first load can still be answering after Save is clicked, so the wait is for the reload whose
 * answer carries this movement, not for the next list answer.
 */
async function saveMovement(page: Page, dialog: Locator, reason: string) {
  const listed = page.waitForResponse(
    async (r) =>
      r.request().method() === 'GET' &&
      new URL(r.url()).pathname === '/api/v1/pos/cash-movements' &&
      Boolean((await r.json()).data?.some((m: { reason: string }) => m.reason === reason))
  );
  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/pos\/cash-movements$/, () =>
    dialog.getByRole('button', { name: 'Hareketi Kaydet' }).click()
  );
  await listed;
}

test('cash put in and taken out of the drawer is recorded and moves the expected cash', async ({ page, request }) => {
  const till = await makeTill(request, 'NAKIT');
  await openTill(page, till);

  await page.getByRole('button', { name: 'Kasa Giriş / Çıkış' }).click();
  const dialog = page.getByRole('dialog', { name: 'Kasa nakit hareketi' });
  await dialog.getByLabel('Tutar (₺)').fill('200');
  await dialog.getByLabel('Açıklama / Sebep').fill('Bozuk para takviyesi');
  await saveMovement(page, dialog, 'Bozuk para takviyesi');
  await expect(dialog.getByText('Bozuk para takviyesi')).toBeVisible();

  await dialog.getByRole('button', { name: 'Nakit Çıkışı' }).click();
  await dialog.getByLabel('Tutar (₺)').fill('75,50');
  await dialog.getByLabel('Açıklama / Sebep').fill('Kargo ödemesi');
  await saveMovement(page, dialog, 'Kargo ödemesi');
  await expect(dialog.getByText('Kargo ödemesi')).toBeVisible();

  const movements = await prisma.cashMovement.findMany({ where: { registerSessionId: till.sessionId, type: { in: ['CASH_IN', 'CASH_OUT'] } }, orderBy: { createdAt: 'asc' } });
  expect(movements.map((m) => [m.type, Number(m.amount)])).toEqual([['CASH_IN', 200], ['CASH_OUT', 75.5]]);
  const active = await (await request.get(`/api/v1/registers/${till.register.id}/sessions/active`)).json();
  expect(active.data.expectedCash).toBe(624.5);
});

test('the end-of-day report shows the session totals and prints only the report', async ({ page, request }) => {
  const till = await makeTill(request, 'RAPOR');
  await openTill(page, till);
  await scan(page, till);
  await pay(page);
  await confirmPayment(page);
  await saleDone(page);
  await request.post('/api/v1/pos/cash-movements', {
    data: { registerSessionId: till.sessionId, type: 'CASH_OUT', amount: 100, reason: 'Temizlik malzemesi' },
  });

  await page.goto('/pos/z-report');
  await page.getByLabel('Kasa oturumu').selectOption(till.sessionId);
  const report = page.locator('#z-report');
  await expect(report).toContainText(till.register.code);
  await expect(report).toContainText(/Net satış\s*500,00/);
  await expect(report).toContainText(/Nakit satışlar\s*₺?\s*500,00/);
  // 500 opening + 500 cash sale - 100 taken out.
  await expect(report).toContainText(/Beklenen nakit\s*900,00/);
  await expect(report).toContainText('Temizlik malzemesi');
  await expect(report).toContainText('mali Z raporu değildir');

  await page.emulateMedia({ media: 'print' });
  await expect(report).toBeVisible();
  await expect(page.getByRole('button', { name: 'Yazdır' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => {
    window.print = () => document.body.setAttribute('data-printed', 'yes');
  });
  await page.getByRole('button', { name: 'Yazdır' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes');
});

test('a return taken at another till leaves that till drawer and shows on its report', async ({ page, request }) => {
  const sold = await makeTill(request, 'SATAN');
  const taking = await makeTill(request, 'ALAN');
  await openTill(page, sold);
  await scan(page, sold);
  await pay(page);
  await confirmPayment(page);
  await saleDone(page);
  const sale = await prisma.sale.findFirstOrThrow({ where: { registerSessionId: sold.sessionId } });

  await openTill(page, taking);
  await page.getByRole('button', { name: 'Satış İadesi' }).click();
  await page.getByPlaceholder(/Satış Numarası Girin/).fill(sale.saleNumber);
  await page.getByRole('button', { name: 'Satış Bul' }).click();
  await page.getByRole('spinbutton').last().fill('1');
  // The notice is drawn from the return's answer and lasts four seconds, so the answer is awaited rather
  // than the screen check given longer.
  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/sales\/[^/]+\/return$/, () =>
    page.getByRole('button', { name: /İadeyi Tamamla/ }).click()
  );
  await expect(page.getByText(/İade Tamamlandı/)).toBeVisible();

  const expectedCashOf = async (till: Till) =>
    (await (await request.get(`/api/v1/registers/${till.register.id}/sessions/active`)).json()).data.expectedCash;
  expect([await expectedCashOf(sold), await expectedCashOf(taking)]).toEqual([1000, 0]);
  await page.goto('/pos/z-report');
  await page.getByLabel('Kasa oturumu').selectOption(taking.sessionId);
  await expect(page.locator('#z-report')).toContainText(/Nakit iadeler\s*₺?\s*500,00/);
});

test('a gift card can be tied to a customer older than the newest twenty', async ({ page }) => {
  const tenant = await tenantId();
  const older = await prisma.customer.create({
    data: { tenantId: tenant, customerCode: `ESKI-${run}`, firstName: 'Nermin', lastName: `Eski ${run}`, createdAt: new Date('2020-01-01') },
  });

  await prisma.customer.createMany({
    data: Array.from({ length: 20 }, (_, i) => ({ tenantId: tenant, customerCode: `YENI-${run}-${i}`, firstName: 'Ayşe', lastName: `Yeni ${run} ${i}` })),
  });

  await page.goto('/gift-cards');
  await page.getByRole('button', { name: 'Yeni Hediye Kartı' }).click();
  await page.getByLabel('Tutar (₺)').fill('50');
  await page.getByLabel('Müşteri ara').fill(`Eski ${run}`);
  await page.getByLabel('Müşteri (isteğe bağlı)').selectOption(older.id);
  await page.getByRole('button', { name: 'Kartı Oluştur' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect.poll(() => prisma.giftCard.count({ where: { customerId: older.id } })).toBe(1);
});

async function makeUser(role: string, name: string, extra: { password?: string; pin?: string }) {
  const tenant = await tenantId();
  const { id: roleId } = await prisma.role.findUniqueOrThrow({ where: { tenantId_name: { tenantId: tenant, name: role } } });
  const email = `${name}-${run}@didim.test`.toLowerCase();
  await prisma.user.create({
    data: {
      tenantId: tenant, name: `${name} ${run}`, email, mustChangePassword: false,
      passwordHash: await bcrypt.hash(extra.password ?? `Kiyi-${run}-Sifre7!`, 10),
      pinHash: extra.pin ? await bcrypt.hash(extra.pin, 10) : null,
      userRoles: { create: [{ roleId }] },
    },
  });
  return email;
}

test('a discount above the staff limit is completed only with a manager PIN', async ({ browser, request }) => {
  const till = await makeTill(request, 'PIN');
  const pin = String(Date.now()).slice(-6);
  const password = `Kiyi-${run}-Sifre7!`;
  await makeUser('MANAGER', 'mudur', { pin });
  const email = await makeUser('STORE_STAFF', 'personel', { password });

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  expect((await page.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();
  await openTill(page, till);
  await scan(page, till);
  await page.getByLabel(`Satır indirimi ${till.productName}`).fill('100');
  await pay(page);
  await confirmPayment(page);

  const dialog = page.getByRole('dialog', { name: 'Yönetici onayı' });
  await dialog.getByLabel('Yönetici PIN').fill(pin === '000000' ? '111111' : '000000');
  await dialog.getByLabel('Onay sebebi').fill('Vitrin ürünü, küçük leke');
  await dialog.getByRole('button', { name: 'Onayla ve Satışı Tamamla' }).click();
  await expect(dialog.getByText('Yönetici PIN kodu hatalı.')).toBeVisible();
  expect(await paymentsOf(till)).toEqual([]);

  await dialog.getByLabel('Yönetici PIN').fill(pin);
  await dialog.getByRole('button', { name: 'Onayla ve Satışı Tamamla' }).click();
  await saleDone(page);
  expect(await paymentsOf(till)).toEqual([['CASH', 400]]);
  await context.close();
});

test('a stock movement is reversed from the history, with a reason', async ({ page, request }) => {
  const till = await makeTill(request, 'GERI');
  const stock = async () =>
    (await prisma.stockBalance.findUniqueOrThrow({ where: { locationId_variantId: { locationId: till.locationId, variantId: till.variant.id } } })).quantity;

  await page.goto('/stock-control');
  const box = page.getByPlaceholder(/\(Enter\)/);
  await box.fill(till.variant.variantSku);
  await box.press('Enter');
  await page.getByTitle('Hareket Geçmişi').click();
  await page.getByRole('button', { name: 'Geri Al', exact: true }).click();
  await page.getByLabel('Geri alma sebebi').fill('Açılış stoğu iki kez girildi');
  // "Geri alındı" is drawn by the movements refresh that follows the reversal, so that refresh is awaited too.
  await clickAndAwaitResponse(page, 'GET', /^\/api\/v1\/stock\/movements$/, () =>
    clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/stock\/movements\/[^/]+\/reverse$/, () =>
      page.getByRole('button', { name: 'Hareketi Geri Al' }).click()
    )
  );

  await expect(page.getByText('Geri alındı')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Geri Al', exact: true })).toHaveCount(0);
  expect(await stock()).toBe(0);
});

test('a customer and a group are created and the customer is put in the group', async ({ page }) => {
  await page.goto('/customers');
  await page.getByRole('button', { name: 'Müşteri Grupları' }).click();
  await page.getByRole('button', { name: 'Yeni Grup' }).click();
  await page.getByLabel('Grup adı').fill(`Toptan ${run}`);
  await page.getByLabel('Grup kodu').fill(`TOP-${run}`);
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await expect(page.getByRole('cell', { name: `Toptan ${run}` })).toBeVisible();

  await page.getByRole('button', { name: 'Müşteriler', exact: true }).last().click();
  await page.getByRole('button', { name: 'Yeni Müşteri' }).click();
  await page.getByLabel('Ad', { exact: true }).fill('Selin');
  await page.getByLabel('Soyad').fill(`Aydın ${run}`);
  await page.getByLabel('Telefon').fill('05321112233');
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();

  await page.getByRole('button', { name: `Selin Aydın ${run}` }).click();
  await page.getByLabel('Müşteri grubu').selectOption({ label: `Toptan ${run}` });
  await expect
    .poll(async () => (await prisma.customer.findFirstOrThrow({ where: { lastName: `Aydın ${run}` }, include: { customerGroup: true } })).customerGroup?.name)
    .toBe(`Toptan ${run}`);
});

test('a price list is saved and a bulk price change is previewed before it is applied', async ({ page, request }) => {
  const till = await makeTill(request, 'FIYAT');
  const price = async () => {
    const variant = await prisma.productVariant.findUniqueOrThrow({ where: { id: till.variant.id }, include: { product: true } });
    return Number(variant.salePrice ?? variant.product.salePrice);
  };
  const before = await price();

  await page.goto('/price-lists');
  await page.getByRole('button', { name: 'Yeni Liste' }).click();
  await page.getByLabel('Liste adı').fill(`Yaz listesi ${run}`);
  await page.getByLabel('Liste kodu').fill(`YAZ-${run}`);
  await page.getByLabel('Ürün ekle').selectOption(till.variant.id);
  await page.getByLabel(`Liste fiyatı ${till.productName}`).fill('450');
  // The new row is drawn by the list reload that follows the save, so that reload is awaited too.
  await clickAndAwaitResponse(page, 'GET', /^\/api\/v1\/price-lists$/, () =>
    clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/price-lists$/, () => page.getByRole('button', { name: 'Listeyi Kaydet' }).click())
  );
  await expect(page.getByRole('row', { name: new RegExp(`Yaz listesi ${run}`) })).toContainText('1');
  const item = await prisma.priceListItem.findFirstOrThrow({ where: { priceList: { code: `YAZ-${run}` } } });
  expect(Number(item.price)).toBe(450);

  const bulkUpdate = /^\/api\/v1\/price-lists\/bulk-update$/;
  // One lira up and then down again, so the shared database ends with the prices it began with.
  for (const [action, expected] of [['FIXED_INCREASE', before + 1], ['FIXED_DECREASE', before]] as const) {
    await page.getByRole('button', { name: 'Toplu Güncelle' }).click();
    await page.getByLabel('İşlem').selectOption(action);
    await page.getByLabel('Değer').fill('1');
    await page.getByLabel('Gerekçe').fill('Test fiyat ayarı');
    const unchanged = await price();
    await clickAndAwaitResponse(page, 'POST', bulkUpdate, () => page.getByRole('button', { name: 'Önizle' }).click());
    await expect(page.getByText(/varyant değişecek/)).toBeVisible();
    expect(await price()).toBe(unchanged);
    await clickAndAwaitResponse(page, 'POST', bulkUpdate, () => page.getByRole('button', { name: 'Fiyatları Güncelle' }).click());
    await expect(page.getByText(/satış fiyatı güncellendi/)).toBeVisible();
    await expect.poll(price).toBe(expected);
  }
});

test('a gift card is issued on screen and pays part of a sale at the till', async ({ page, request }) => {
  const till = await makeTill(request, 'KART');

  await page.goto('/gift-cards');
  await page.getByRole('button', { name: 'Yeni Hediye Kartı' }).click();
  await page.getByLabel('Tutar (₺)').fill('300');
  await page.getByRole('button', { name: 'Kartı Oluştur' }).click();
  const code = (await page.getByRole('status').locator('strong').innerText()).trim();

  await openTill(page, till);
  await scan(page, till);
  await pay(page);
  await page.getByLabel('Hediye kartı kodu').fill(code);
  await page.getByRole('button', { name: 'Kartı Sorgula' }).click();
  await expect(page.getByLabel(/Karttan çekilecek/)).toHaveValue('300');
  await confirmPayment(page);
  await saleDone(page);

  expect(await paymentsOf(till)).toEqual([['CASH', 200], ['GIFT_CARD', 300]]);
  const card = await prisma.giftCard.findFirstOrThrow({ where: { code } });
  expect([Number(card.currentBalance), card.status]).toEqual([0, 'FULLY_REDEEMED']);
});

test('the customer chosen at the till pays with points and earns on the rest', async ({ page, request }) => {
  const till = await makeTill(request, 'PUAN');
  const customer = await prisma.customer.create({
    data: {
      tenantId: till.tenant, customerCode: `PUAN-${run}`, firstName: 'Emre', lastName: `Kaya ${run}`,
      loyaltyAccount: { create: { tenantId: till.tenant, pointsBalance: 100, lifetimeEarned: 100 } },
    },
  });

  await openTill(page, till);
  await scan(page, till);
  await chooseCustomer(page, `Emre Kaya ${run}`);
  await expect(page.getByText('100 puan')).toBeVisible();
  await pay(page);
  await page.getByLabel(/Kullanılacak puan/).fill('100');
  await confirmPayment(page);
  await saleDone(page);
  // The receipt, at the till and reopened from the sales history, names the customer.
  await expect(page.getByText(`Emre Kaya ${run}`)).toBeVisible();
  const sale = await prisma.sale.findFirstOrThrow({ where: { registerSessionId: till.sessionId } });
  const reopened = await (await request.get(`/api/v1/sales/${sale.id}`)).json();
  expect(reopened.data.customer).toEqual({ firstName: 'Emre', lastName: `Kaya ${run}` });

  expect(await paymentsOf(till)).toEqual([['CASH', 400], ['LOYALTY_POINTS', 100]]);
  const account = await prisma.loyaltyAccount.findFirstOrThrow({ where: { customerId: customer.id } });
  // The 100 points are spent; the 400 ₺ paid in money earns 1 point per 100 ₺.
  expect(Number(account.pointsBalance)).toBe(4);
});

// Intent (a later ask): a return of a sale paid with a gift card and points shows, before it is taken, what
// goes back where, and puts the card's and the points' shares back.
test('a return shows what goes back where and puts the gift card and points shares back', async ({ page, request }) => {
  const till = await makeTill(request, 'IADE');
  const customer = await prisma.customer.create({
    data: {
      tenantId: till.tenant, customerCode: `IADE-${run}`, firstName: 'Ayşe', lastName: `Demir ${run}`,
      loyaltyAccount: { create: { tenantId: till.tenant, pointsBalance: 100, lifetimeEarned: 100 } },
    },
  });
  const card = (await (await request.post('/api/v1/gift-cards', { data: { amount: 300 } })).json()).data.giftCard;
  const sold = await (await request.post('/api/v1/sales/complete', {
    data: {
      registerId: till.register.id, registerSessionId: till.sessionId, customerId: customer.id, idempotencyKey: `iade-${run}`,
      items: [{ variantId: till.variant.id, quantity: 1, sourceLocationId: till.locationId }],
      payments: [
        { paymentType: 'GIFT_CARD', amount: 300, referenceNo: card.code },
        { paymentType: 'LOYALTY_POINTS', amount: 100 },
        { paymentType: 'CASH', amount: 100 },
      ],
    },
  })).json();
  expect(sold.success).toBeTruthy();

  await openTill(page, till);
  await page.getByRole('button', { name: 'Satış İadesi' }).click();
  await page.getByPlaceholder(/Satış Numarası Girin/).fill(sold.data.saleNumber);
  await page.getByRole('button', { name: 'Satış Bul' }).click();
  await page.getByRole('spinbutton').last().fill('1');

  const refund = page.getByRole('region', { name: 'Geri ödeme' });
  await expect(refund.getByRole('listitem')).toHaveText([
    /Nakit · kasadan ödenir\s*₺100,00/,
    new RegExp(`Hediye kartı \\*{4}-${card.code.slice(-4)} · karta geri yüklenir\\s*₺300,00`),
    /Sadakat puanı \(100 puan\) · puan hesabına geri yüklenir\s*₺100,00/,
  ]);
  await expect(refund).toContainText(/Geri ödenecek\s*₺500,00/);
  await expect(refund).toContainText('Bu satıştan kazanılan 4 puan müşterinin hesabından düşülür.');

  await page.getByRole('button', { name: /İadeyi Tamamla/ }).click();
  await expect(page.getByText(/İade Tamamlandı/)).toBeVisible();
  const after = await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id } });
  const account = await prisma.loyaltyAccount.findUniqueOrThrow({ where: { customerId: customer.id } });
  expect([Number(after.currentBalance), Number(account.pointsBalance)]).toEqual([300, 100]);
});

// Intent (the task's ask): the price in the price list tied to a customer group is the price the till charges
// once a customer of that group is selected, and only while that customer is selected.
test('the price list of the selected customer group prices the sale at the till', async ({ browser, request }) => {
  const till = await makeTill(request, 'LISTE');
  const group = await prisma.customerGroup.create({ data: { tenantId: till.tenant, name: `Toptan ${run}`, code: `LST-${run}` } });
  await prisma.priceList.create({
    data: {
      tenantId: till.tenant, name: `Toptancı fiyatı ${run}`, code: `LSTF-${run}`, customerGroupId: group.id,
      items: { create: [{ variantId: till.variant.id, price: 400 }] },
    },
  });
  await prisma.customer.create({
    data: { tenantId: till.tenant, customerCode: `LST-${run}`, firstName: 'Selin', lastName: `Liste ${run}`, customerGroupId: group.id },
  });
  // A cashier may not change prices: the list price has to be the till's own price, not an override.
  const password = `Kiyi-${run}-Sifre7!`;
  const email = await makeUser('CASHIER', 'kasiyer', { password });
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  expect((await page.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();

  await openTill(page, till);
  await scan(page, till);
  const subtotal = page.getByText('Ara Toplam').locator('..');
  const listName = page.getByText(`Toptancı fiyatı ${run}`);
  await expect(subtotal).toContainText('500.00');

  await chooseCustomer(page, `Selin Liste ${run}`);
  await expect(subtotal).toContainText('400.00');
  await expect(listName).toBeVisible();

  await page.getByRole('button', { name: 'Müşteriyi kaldır' }).click();
  await expect(subtotal).toContainText('500.00');
  await expect(listName).toBeHidden();

  await chooseCustomer(page, `Selin Liste ${run}`);
  await expect(subtotal).toContainText('400.00');
  await pay(page);
  await confirmPayment(page);
  await saleDone(page);

  expect(await paymentsOf(till)).toEqual([['CASH', 400]]);
  const line = await prisma.saleItem.findFirstOrThrow({ where: { sale: { registerSessionId: till.sessionId } } });
  expect([Number(line.unitPrice), Number(line.originalUnitPrice)]).toEqual([400, 500]);
  await context.close();
});

// Intent (the ask): the till's line discount and the cash received take an amount typed with a decimal comma as
// typed, or refuse it, in an English-language browser, where a number box read "12,50" as 1250.
test.describe('till money boxes typed with a decimal comma in an English-language browser', () => {
  test.use({ locale: 'en-US' });

  test('a line discount and the cash received typed with a comma are read as typed', async ({ page, request }) => {
    const till = await makeTill(request, 'VIRGUL');
    await openTill(page, till);
    await scan(page, till);
    const discount = page.getByLabel(`Satır indirimi ${till.productName}`);
    await discount.pressSequentially('12.345');
    await expect(discount).toHaveAttribute('aria-invalid', 'true');
    await pay(page);
    await expect(page.getByText(`Satır indirimi anlaşılmadı: ${till.productName}.`, { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Onayla ve Satışı Tamamla' })).toBeHidden();
    expect(await paymentsOf(till)).toEqual([]);

    await discount.fill('');
    await discount.pressSequentially('12,50');
    await pay(page);
    await page.getByLabel('Alınan Nakit Tutar').pressSequentially('500,50');
    // 500 less the 12,50 discount is 487,50 due.
    await expect(page.getByText('Para Üstü:').locator('..')).toContainText('13.00 ₺');
    await confirmPayment(page);
    await saleDone(page);

    expect(await paymentsOf(till)).toEqual([['CASH', 487.5]]);
    const lines = await prisma.saleItem.findMany({ where: { sale: { registerSessionId: till.sessionId } } });
    expect(lines.map((l) => Number(l.discountAmount))).toEqual([12.5]);
  });
});

// Intent (the ask): the drawer cash amount, a gift card's amount when it is issued and when it pays at the till, a
// price list price, the bulk price change value and the till's mixed payment parts, given "1.000" or "1,000", save 1000
// or are refused with an example; none saves 1. Points to spend at the till read through the same rule, and so does
// the cash counted at day close. The opening cash of a till session, given the same, opens the till at 1000 or is
// refused with an example; it never opens at 1.
test.describe('money boxes given an amount with a thousands separator', () => {
  const grouped = ['1.000', '1,000'];
  const refusal = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text });
  // Every sale the page sends, so a refused click is seen to have sent none once the sale that follows is done.
  const salesSent = (page: Page) => {
    const sent: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/v1/sales/complete') sent.push(r.url());
    });
    return sent;
  };

  test('the drawer cash amount is refused and 1000 typed without a separator is recorded as 1000', async ({ page, request }) => {
    const till = await makeTill(request, 'BINNAKIT');
    await openTill(page, till);
    await page.getByRole('button', { name: 'Kasa Giriş / Çıkış' }).click();
    const dialog = page.getByRole('dialog', { name: 'Kasa nakit hareketi' });
    await dialog.getByLabel('Açıklama / Sebep').fill('Bozuk para takviyesi');
    for (const typed of grouped) {
      await dialog.getByLabel('Tutar (₺)').fill(typed);
      await dialog.getByRole('button', { name: 'Hareketi Kaydet' }).click();
      await expect(refusal(page, 'Tutar anlaşılmadı.')).toContainText('ör. 152,50');
    }

    await dialog.getByLabel('Tutar (₺)').fill('1000');
    await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/pos\/cash-movements$/, () =>
      dialog.getByRole('button', { name: 'Hareketi Kaydet' }).click()
    );
    const movements = await prisma.cashMovement.findMany({ where: { registerSessionId: till.sessionId, type: { in: ['CASH_IN', 'CASH_OUT'] } } });
    expect(movements.map((m) => [m.type, Number(m.amount)])).toEqual([['CASH_IN', 1000]]);
  });

  test('a gift card amount is refused and 1000 typed without a separator issues a 1000 card', async ({ page }) => {
    const before = await prisma.giftCard.count();
    await page.goto('/gift-cards');
    await page.getByRole('button', { name: 'Yeni Hediye Kartı' }).click();
    for (const typed of grouped) {
      await page.getByLabel('Tutar (₺)').fill(typed);
      await page.getByRole('button', { name: 'Kartı Oluştur' }).click();
      await expect(refusal(page, 'Tutar anlaşılmadı.')).toContainText('ör. 152,50');
    }

    await page.getByLabel('Tutar (₺)').fill('1000');
    await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/gift-cards$/, () => page.getByRole('button', { name: 'Kartı Oluştur' }).click());
    const code = (await page.getByRole('status').locator('strong').innerText()).trim();
    expect(Number((await prisma.giftCard.findFirstOrThrow({ where: { code } })).initialBalance)).toBe(1000);
    expect(await prisma.giftCard.count()).toBe(before + 1);
  });

  test('a price list price and a bulk change value are refused, and a 1000 list price is saved as 1000', async ({ page, request }) => {
    const till = await makeTill(request, 'BINFIYAT');
    const code = `BIN-${run}`;
    await page.goto('/price-lists');
    await page.getByRole('button', { name: 'Yeni Liste' }).click();
    await page.getByLabel('Liste adı').fill(`Bayi listesi ${run}`);
    await page.getByLabel('Liste kodu').fill(code);
    await page.getByLabel('Ürün ekle').selectOption(till.variant.id);
    const price = page.getByLabel(`Liste fiyatı ${till.productName}`);
    for (const typed of grouped) {
      await price.fill(typed);
      await page.getByRole('button', { name: 'Listeyi Kaydet' }).click();
      await expect(refusal(page, `Liste fiyatı anlaşılmadı: ${till.productName}`)).toContainText('ör. 152,50');
    }

    await price.fill('1000');
    await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/price-lists$/, () => page.getByRole('button', { name: 'Listeyi Kaydet' }).click());
    const items = await prisma.priceListItem.findMany({ where: { priceList: { code } } });
    expect(items.map((i) => Number(i.price))).toEqual([1000]);

    const bulkRequests: string[] = [];
    page.on('request', (r) => {
      if (new URL(r.url()).pathname === '/api/v1/price-lists/bulk-update') bulkRequests.push(r.url());
    });
    await page.getByRole('button', { name: 'Toplu Güncelle' }).click();
    await page.getByLabel('İşlem').selectOption('FIXED_INCREASE');
    await page.getByLabel('Gerekçe').fill('Yıl sonu fiyat ayarı');
    for (const typed of grouped) {
      await page.getByLabel('Değer').fill(typed);
      await page.getByRole('button', { name: 'Önizle' }).click();
      await expect(refusal(page, 'Değer anlaşılmadı.')).toContainText('ör. 152,50');
    }
    await expect(page.getByText(/varyant değişecek/)).toBeHidden();
    expect(bulkRequests).toEqual([]);
  });

  test('a mixed payment part is refused at the till and the parts typed without a separator are booked', async ({ page, request }) => {
    const till = await makeTill(request, 'BINKARMA', 1500);
    const saleRequests = salesSent(page);
    await openTill(page, till);
    await scan(page, till);
    await page.getByRole('button', { name: /Karma Ödeme/ }).click();
    await pay(page);
    const cash = page.getByLabel('Nakit kısmı');
    const card = page.getByLabel('Kart kısmı');
    // Read as 1, each grouped part below would make the 1500 due add up and be booked as a 1 ₺ part.
    for (const [box, other, otherPart, label] of [[cash, card, '1499', 'Nakit kısmı'], [card, cash, '1499', 'Kart kısmı']] as const) {
      await other.fill(otherPart);
      for (const typed of grouped) {
        await box.fill(typed);
        await expect(box).toHaveAttribute('aria-invalid', 'true');
        await expect(refusal(page, `${label} anlaşılmadı.`)).toContainText('ör. 152,50');
        await confirmPayment(page);
      }
    }

    await cash.fill('1000');
    await card.fill('500');
    await confirmPayment(page);
    await saleDone(page);
    expect(saleRequests).toHaveLength(1);
    expect(await paymentsOf(till)).toEqual([['CASH', 1000], ['CREDIT_CARD', 500]]);
  });

  test('a gift card amount or points are refused at the till and 1000 from the card is taken as 1000', async ({ page, request }) => {
    const till = await makeTill(request, 'BINKART', 1500);
    const card = (await (await request.post('/api/v1/gift-cards', { data: { amount: 2000 } })).json()).data.giftCard;
    await prisma.customer.create({
      data: {
        tenantId: till.tenant, customerCode: `BIN-${run}`, firstName: 'Deniz', lastName: `Binlik ${run}`,
        loyaltyAccount: { create: { tenantId: till.tenant, pointsBalance: 2000, lifetimeEarned: 2000 } },
      },
    });
    const saleRequests = salesSent(page);
    await openTill(page, till);
    await scan(page, till);
    await chooseCustomer(page, `Deniz Binlik ${run}`);
    await expect(page.getByText('2.000 puan')).toBeVisible();
    await pay(page);
    await page.getByLabel('Hediye kartı kodu').fill(card.code);
    await page.getByRole('button', { name: 'Kartı Sorgula' }).click();
    const fromCard = page.getByLabel(/Karttan çekilecek/);
    const points = page.getByLabel(/Kullanılacak puan/);

    for (const typed of grouped) {
      await fromCard.fill(typed);
      await expect(refusal(page, 'Karttan çekilecek tutar anlaşılmadı.')).toContainText('ör. 152,50');
      await confirmPayment(page);
    }
    await fromCard.fill('1000');
    for (const typed of grouped) {
      await points.fill(typed);
      await expect(refusal(page, 'Kullanılacak puan anlaşılmadı.')).toContainText('ör. 150');
      await confirmPayment(page);
    }

    await points.fill('200');
    await confirmPayment(page);
    await saleDone(page);
    expect(saleRequests).toHaveLength(1);
    expect(await paymentsOf(till)).toEqual([['CASH', 300], ['GIFT_CARD', 1000], ['LOYALTY_POINTS', 200]]);
    expect(Number((await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id } })).currentBalance)).toBe(1000);
  });

  test('the cash counted at day close is refused and 1000 typed without a separator closes the till at 1000', async ({ page, request }) => {
    const till = await makeTill(request, 'BINSAYIM');
    // 500 opening + 500 put in: 1000 is expected, so "1.000" read as 1 would close 999 short.
    await request.post('/api/v1/pos/cash-movements', {
      data: { registerSessionId: till.sessionId, type: 'CASH_IN', amount: 500, reason: 'Bozuk para takviyesi' },
    });
    const closePath = `/api/v1/registers/${till.register.id}/close`;
    const closeRequests: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === closePath) closeRequests.push(r.url());
    });
    await openTill(page, till);
    await page.getByRole('button', { name: 'Kasa Kapat' }).click();
    const counted = page.getByLabel('Sayın Kasa Nakit Tutarı (₺)');
    const close = page.getByRole('button', { name: 'Oturumu Kapat ve Mutabakat Yap' });
    for (const typed of grouped) {
      await counted.fill(typed);
      await expect(counted).toHaveAttribute('aria-invalid', 'true');
      await expect(refusal(page, 'Sayılan nakit anlaşılmadı.')).toContainText('ör. 152,50');
      // Nothing readable is counted, so there is no difference for a manager to approve.
      await expect(page.getByText('Sayılan Nakit:').locator('..')).toContainText('—');
      await expect(page.getByPlaceholder('Yönetici hesabının şifresi...')).toBeHidden();
      await close.click();
    }

    await counted.fill('1000');
    await clickAndAwaitResponse(page, 'POST', new RegExp(`^${closePath}$`), () => close.click());
    expect(closeRequests).toHaveLength(1);
    const session = await prisma.registerSession.findUniqueOrThrow({ where: { id: till.sessionId } });
    expect([session.status, Number(session.closingCash), Number(session.difference)]).toEqual(['CLOSED', 1000, 0]);
  });

  test('the opening cash is refused and 1000 typed without a separator opens the till at 1000', async ({ page }) => {
    const { register } = await makeRegister('BINACILIS');
    const openPath = `/api/v1/registers/${register.id}/open`;
    const openRequests: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === openPath) openRequests.push(r.url());
    });
    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await clickAndAwaitResponse(page, 'GET', new RegExp(`^/api/v1/registers/${register.id}/sessions/active$`), () =>
      page.locator('header select').selectOption(register.id).then(() => undefined)
    );
    await page.getByRole('button', { name: 'Kasa Aç', exact: true }).click();
    const opening = page.getByLabel('Açılış Nakit Parası (₺)');
    const start = page.getByRole('button', { name: 'Kasa Oturumunu Başlat' });
    // The window starts the session from its button and from Enter; each is tried with one of the two spellings.
    const tries: [string, () => Promise<void>][] = [['1.000', () => start.click()], ['1,000', () => opening.press('Enter')]];
    for (const [typed, submit] of tries) {
      await opening.fill(typed);
      await expect(opening).toHaveAttribute('aria-invalid', 'true');
      await expect(refusal(page, 'Açılış nakdi anlaşılmadı.')).toContainText('ör. 152,50');
      await submit();
    }

    await opening.fill('1000');
    await clickAndAwaitResponse(page, 'POST', new RegExp(`^${openPath}$`), () => start.click());
    expect(openRequests).toHaveLength(1);
    const sessions = await prisma.registerSession.findMany({ where: { registerId: register.id } });
    expect(sessions.map((s) => [s.status, Number(s.openingCash)])).toEqual([['OPEN', 1000]]);
  });
});

// Intent (the defect): the day-close window asked for a manager above a fixed 250 ₺ while the close itself
// applies the threshold saved in Settings, so a till short by more than a lower threshold could not be closed,
// and one short by less than a higher threshold was asked for a manager the close did not need.
test.describe('the day-close window asks for a manager above the threshold saved in Settings', () => {
  const THRESHOLD_KEY = 'cashDifferenceManagerApprovalThreshold';
  let saved: string | null = null;

  test.beforeAll(async () => {
    const setting = await prisma.systemSetting.findUnique({ where: { tenantId_key: { tenantId: await tenantId(), key: THRESHOLD_KEY } } });
    saved = setting?.value ?? null;
  });

  test.afterEach(async () => {
    const tenant = await tenantId();
    if (saved === null) await prisma.systemSetting.deleteMany({ where: { tenantId: tenant, key: THRESHOLD_KEY } });
    else await setThreshold(saved);
  });

  /** Stores the threshold as the Settings screen saves "Kasa farkında yönetici onayı eşiği (₺)": the amount as a plain number. */
  async function setThreshold(value: string) {
    const tenant = await tenantId();
    await prisma.systemSetting.upsert({
      where: { tenantId_key: { tenantId: tenant, key: THRESHOLD_KEY } },
      update: { value },
      create: { tenantId: tenant, key: THRESHOLD_KEY, value },
    });
  }

  /** A till of the test's own with 500 ₺ in the drawer, so 500 is the expected cash. */
  async function openDrawer(request: APIRequestContext, name: string) {
    const { register } = await makeRegister(name);
    const opened = await (await request.post(`/api/v1/registers/${register.id}/open`, { data: { openingCash: 500 } })).json();
    expect(opened.success).toBeTruthy();
    return { register, sessionId: opened.data.id as string };
  }

  /** Opens the close window, waiting for the session answer it asks for on opening, and types the count. */
  async function countAtClose(page: Page, till: Pick<Till, 'register'>, counted: string) {
    await clickAndAwaitResponse(page, 'GET', new RegExp(`^/api/v1/registers/${till.register.id}/sessions/active$`), () =>
      page.getByRole('button', { name: 'Kasa Kapat' }).click()
    );
    await page.getByLabel('Sayın Kasa Nakit Tutarı (₺)').fill(counted);
  }

  const closeButton = (page: Page) => page.getByRole('button', { name: 'Oturumu Kapat ve Mutabakat Yap' });
  const closePath = (till: Pick<Till, 'register'>) => new RegExp(`^/api/v1/registers/${till.register.id}/close$`);

  test('below 250: 150 short over a threshold of 100 asks for a manager and closes with one', async ({ page, request }) => {
    const till = await openDrawer(request, 'ESIK100');
    const password = `Kiyi-${run}-Sifre7!`;
    const managerEmail = await makeUser('MANAGER', 'kapanis', { password });
    // Already on screen with the till chosen when the threshold changes: opening the window reads it again.
    await openTill(page, till);
    await setThreshold('100');
    await countAtClose(page, till, '350');

    await expect(page.getByText('Kasa Farkı (₺150,00) ₺100,00 Eşiğini Aştı — YÖNETİCİ ONAYI GEREKLİDİR')).toBeVisible();
    await page.locator('input[type="email"]').fill(managerEmail);
    await page.getByPlaceholder('Yönetici hesabının şifresi...').fill(password);
    await page.getByPlaceholder('Kasa farkının sebebi ve onay açıklaması...').fill('Sayımda bozuk para eksik çıktı');
    await clickAndAwaitResponse(page, 'POST', closePath(till), () => closeButton(page).click());

    const session = await prisma.registerSession.findUniqueOrThrow({ where: { id: till.sessionId } });
    expect([session.status, Number(session.difference)]).toEqual(['CLOSED', -150]);
    const approvals = await prisma.managerApproval.findMany({ where: { targetEntityId: till.sessionId } });
    expect(approvals.map((a) => (a.metadata as { threshold: number }).threshold)).toEqual([100]);
  });

  test('above 250: 400 short under a threshold of 1000 closes without a manager', async ({ page, request }) => {
    const till = await openDrawer(request, 'ESIK1000');
    await setThreshold('1000');
    await openTill(page, till);
    await countAtClose(page, till, '100');

    await expect(page.getByText('Canlı Kasa Farkı:').locator('..')).toContainText('-₺400,00');
    await expect(page.getByText(/Eşiğini Aştı/)).toBeHidden();
    await expect(page.getByPlaceholder('Yönetici hesabının şifresi...')).toBeHidden();
    await clickAndAwaitResponse(page, 'POST', closePath(till), () => closeButton(page).click());

    const session = await prisma.registerSession.findUniqueOrThrow({ where: { id: till.sessionId } });
    expect([session.status, Number(session.difference)]).toEqual(['CLOSED', -400]);
    expect(await prisma.managerApproval.count({ where: { targetEntityId: till.sessionId } })).toBe(0);
  });
});

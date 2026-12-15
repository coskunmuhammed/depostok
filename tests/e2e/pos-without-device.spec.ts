// Intent (15 Aralık 2026 kararı): on a register with a fiscal device, whoever may skip it saves a sale from the payment window
// without sending it there; the sale is done at once, the stock is out, nothing waits for a receipt, and the
// sales screen tells it apart and filters to it.
import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { clickAndAwaitResponse } from '../support/await-response';
import { FakeHugin } from '../support/fake-hugin';

const prisma = new PrismaClient();
const device = new FakeHugin();
const run = Date.now().toString(36).toUpperCase();
const SERIAL = `E2E${run}`.slice(0, 12);

test.beforeAll(async () => {
  await device.start(Number(process.env.E2E_HUGIN_PORT ?? 3987));
});

test.afterAll(async () => {
  await device.stop();
  await prisma.fiscalDevice.updateMany({ where: { serialNo: SERIAL }, data: { isActive: false } });
  await prisma.$disconnect();
});

test('a sale saved without the device completes at once, takes the stock out and shows as Yazar kasasız', async ({ page }) => {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } });
  const register = await prisma.cashRegister.findFirstOrThrow({ where: { tenantId: tenant.id, code: 'KASA-01' } });
  const shelf = await prisma.location.findFirstOrThrow({ where: { warehouseId: register.warehouseId } });
  const product = await (await page.request.post('/api/product', {
    data: { name: `Cihazsız Şal ${run}`, mainSku: `CSZ-${run}`, purchasePrice: 100, salePrice: 250 },
  })).json();
  const variants = await (await page.request.post('/api/product/generate-variants', {
    data: { productId: product.data.id, sizes: ['STD'], colors: ['Bej'] },
  })).json();
  const variantId: string = variants.data[0].id;
  await page.request.post('/api/v1/stock/adjust', {
    data: { variantId, locationId: shelf.id, adjustmentType: 'MANUAL_INCREASE', quantity: 10, reason: 'Açılış stoğu' },
  });
  const barcode = await prisma.barcode.findFirstOrThrow({ where: { variantId } });
  // Refused when another spec left the session open, which serves as well.
  await page.request.post(`/api/v1/registers/${register.id}/open`, { data: { openingCash: 500 } });
  // An ordinary sale first, while the register has no device, for the filter below to leave out.
  const session = await prisma.registerSession.findFirstOrThrow({ where: { registerId: register.id, status: 'OPEN' } });
  const ordinary = await page.request.post('/api/v1/sales/complete', {
    data: {
      registerId: register.id,
      registerSessionId: session.id,
      items: [{ variantId, quantity: 1, unitPrice: 250 }],
      payments: [{ paymentType: 'CASH', amount: 250 }],
      idempotencyKey: `E2E-ORD-${run}`,
    },
  });
  expect(ordinary.ok()).toBe(true);
  const ordinarySale = await prisma.sale.findFirstOrThrow({ where: { idempotencyKey: `E2E-ORD-${run}` } });
  const connected = await page.request.put('/api/v1/fiscal/devices', {
    data: { registerId: register.id, serialNo: SERIAL, isActive: true },
  });
  expect(connected.ok()).toBe(true);

  const stock = async () => (await prisma.stockBalance.findFirstOrThrow({ where: { variantId, locationId: shelf.id } })).quantity;
  const scanBox = page.getByPlaceholder('Barkod Okutun', { exact: false });

  await page.goto('/pos');
  await expect(page.getByText('OTURUM AÇIK')).toBeVisible();
  await scanBox.fill(barcode.code);
  await clickAndAwaitResponse(page, 'GET', /^\/api\/v1\/pos\/products\/lookup$/, () => scanBox.press('Enter'));
  await expect(page.getByText(`Barkod: ${barcode.code}`)).toBeVisible();

  // The server reached the stand-in: a register it cannot reach would hide that the device was skipped.
  await expect(page.getByText('Yazar kasa bağlı değil')).toHaveCount(0);
  expect(device.calls.length).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'SATIŞI TAMAMLA' }).click();
  const skipBox = page.getByLabel('Yazar kasaya göndermeden kaydet');
  await expect(skipBox).toBeVisible();
  // One or the other: the invoice goes through the device.
  await skipBox.check();
  await expect(page.getByLabel('Fatura istiyor (e-Arşiv)')).toBeDisabled();
  await page.getByLabel('Belge no (isteğe bağlı)').fill(`FIS-${run}`);

  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/sales\/complete$/, () =>
    page.getByRole('button', { name: 'Onayla ve Satışı Tamamla' }).click()
  );
  await expect(page.getByRole('heading', { name: 'SATIŞ TAMAMLANDI' })).toBeVisible();
  await expect(page.getByText('Fiş Bekliyor')).toHaveCount(0);

  const sale = await prisma.sale.findFirstOrThrow({ where: { withoutDevice: true, items: { some: { variantId } } }, include: { movements: true } });
  expect(sale).toMatchObject({ status: 'COMPLETED', withoutDevice: true, externalDocumentNo: `FIS-${run}` });
  expect(sale.movements.map((m) => m.type)).toEqual(['SATIS']);
  expect(await stock()).toBe(8);
  expect(await prisma.fiscalJob.count({ where: { saleId: sale.id } })).toBe(0);
  expect(device.receipts).toHaveLength(0);

  await page.goto('/sales');
  const row = page.getByRole('row', { name: new RegExp(sale.saleNumber) });
  await expect(row).toContainText(`Yazar kasasız · Belge FIS-${run}`);
  await expect(row).toContainText('Tamamlandı');

  await page.getByLabel('Yazar kasasız').check();
  await expect(page.getByRole('row', { name: new RegExp(sale.saleNumber) })).toBeVisible();
  // Only the header row has no label left.
  await expect(page.getByRole('row').filter({ hasNotText: 'Yazar kasasız' })).toHaveCount(1);
  await page.getByLabel('Yazar kasasız').uncheck();
  await expect(page.getByRole('row', { name: new RegExp(ordinarySale.saleNumber) })).toBeVisible();

  // The end of day report and the dashboard each count it on a line of its own.
  await page.goto('/pos/z-report');
  await page.getByLabel('Kasa oturumu').selectOption(session.id);
  await expect(page.getByText('Yazar kasaya gitmeyen satış')).toBeVisible();
  await page.goto('/pos/dashboard');
  await expect(page.getByText(/Yazar kasaya gitmeyen: \d+ adet/)).toBeVisible();
});

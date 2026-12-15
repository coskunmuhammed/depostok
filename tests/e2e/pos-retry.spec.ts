// Intent: a sale whose answer was lost is never sold a second time, even after the cart is changed and paid again;
// the till says which sale was recorded until the cart is cleared.
import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { clickAndAwaitResponse } from '../support/await-response';

const prisma = new PrismaClient();
const run = Date.now().toString(36).toUpperCase();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('a changed cart after a lost answer does not sell the first items again', async ({ page }) => {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } });
  const register = await prisma.cashRegister.findFirstOrThrow({ where: { tenantId: tenant.id, code: 'KASA-01' } });
  const shelf = await prisma.location.findFirstOrThrow({ where: { warehouseId: register.warehouseId } });
  const product = await (await page.request.post('/api/product', {
    data: { name: `Keten Şal ${run}`, mainSku: `SAL-${run}`, purchasePrice: 100, salePrice: 250 },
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

  const sales = () => prisma.sale.findMany({ where: { items: { some: { variantId } } }, orderBy: { createdAt: 'asc' } });
  const scanBox = page.getByPlaceholder('Barkod Okutun', { exact: false });
  const scan = async () => {
    await scanBox.fill(barcode.code);
    await scanBox.press('Enter');
  };
  const payCash = async () => {
    await page.getByRole('button', { name: 'SATIŞI TAMAMLA' }).click();
    await page.getByRole('button', { name: 'Onayla ve Satışı Tamamla' }).click();
  };
  const closePayment = () => page.getByRole('button', { name: 'Vazgeç (Esc)' }).click();

  await page.goto('/pos');
  await expect(page.getByText('OTURUM AÇIK')).toBeVisible();
  // In the suite's order this is the first scan, so its lookup also waits for next dev to compile the route.
  await clickAndAwaitResponse(page, 'GET', /^\/api\/v1\/pos\/products\/lookup$/, scan);
  await expect(page.getByText(`Barkod: ${barcode.code}`)).toBeVisible();

  // The server records the sale, the till never hears of it.
  await page.route('**/api/v1/sales/complete', async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await payCash();
  await expect.poll(async () => (await sales()).length).toBe(1);
  const [{ saleNumber }] = await sales();
  await closePayment();

  const refusal = page.getByText(`Önceki basış ${saleNumber} numaralı satışı kaydetti`, { exact: false });
  await scan();
  await payCash();
  await expect(refusal).toBeVisible();
  await expect(refusal).toBeHidden();
  await closePayment();

  // Pressing again must still be refused: the first piece is already sold.
  const answered = page.waitForResponse('**/api/v1/sales/complete');
  await payCash();
  expect((await answered).status()).toBe(409);
  await closePayment();
  expect(await sales()).toHaveLength(1);

  // Once cleared, the cart is a new sale.
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Sepeti Temizle' }).click();
  await scan();
  await payCash();
  await expect(page.getByRole('heading', { name: 'SATIŞ TAMAMLANDI' })).toBeVisible();
  expect(await sales()).toHaveLength(2);
});

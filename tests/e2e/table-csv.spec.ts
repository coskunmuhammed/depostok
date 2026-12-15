// Intent: the "CSV Dışa Aktar" file of a table keeps names starting with =, +, -, @ from running as a
// formula when a spreadsheet opens it, and keeps quotes inside their cell.
import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import fs from 'fs';

const prisma = new PrismaClient();
const sku = `CSV-${Date.now().toString(36).toUpperCase()}`;

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('the product table CSV writes formula-like names as text and keeps quotes in their cell', async ({ page, request }) => {
  const names = ['=HYPERLINK("https://ornek.com";"Tıkla")', '+Plus Tişört', '-%50 Çorap', '@marka Şapka', 'Kemer 5" "Deri"'];
  for (const [i, name] of names.entries()) {
    const created = await request.post('/api/product', { data: { name, mainSku: `${sku}-${i + 1}`, purchasePrice: 200, salePrice: 500 } });
    expect(created.ok()).toBeTruthy();
  }

  await page.goto('/products');
  const box = page.getByPlaceholder(/\(Enter\)/);
  await box.fill(sku);
  await box.press('Enter');
  await expect(page.getByRole('row').filter({ hasText: sku })).toHaveCount(names.length);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV Dışa Aktar' }).click();
  const lines = fs.readFileSync(await (await download).path(), 'utf8').split(/\r?\n/);
  // The first cell of each product row, still in its quoted CSV form.
  const nameCells = lines.slice(1).map((line) => line.match(/^"(?:[^"]|"")*"/)?.[0]);
  expect(nameCells.sort()).toEqual(
    [
      `"'=HYPERLINK(""https://ornek.com"";""Tıkla"")"`,
      `"'+Plus Tişört"`,
      `"'-%50 Çorap"`,
      `"'@marka Şapka"`,
      `"Kemer 5"" ""Deri"""`,
    ].sort()
  );
});

// Intent: Excel on a Turkish computer opens a table's CSV into columns, since ";" is its list separator there,
// and shows a barcode as typed instead of 8,69732E+12.
test('the stock table CSV is ";" separated and keeps the barcode as typed', async ({ page, request }) => {
  const stockSku = `STK-${Date.now().toString(36).toUpperCase()}`;
  const product = await (await request.post('/api/product', {
    data: { name: 'Keten Gömlek', mainSku: stockSku, purchasePrice: 200, salePrice: 500 },
  })).json();
  const [variant] = (await (await request.post('/api/product/generate-variants', {
    data: { productId: product.data.id, sizes: ['M'], colors: ['Beyaz'] },
  })).json()).data;
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } });
  const shelf = await prisma.location.findFirstOrThrow({ where: { tenantId: tenant.id }, orderBy: { code: 'asc' } });
  const adjusted = await request.post('/api/v1/stock/adjust', {
    data: { variantId: variant.id, locationId: shelf.id, adjustmentType: 'MANUAL_INCREASE', quantity: 12, reason: 'Açılış stoğu' },
  });
  expect(adjusted.ok()).toBeTruthy();
  const barcode = await prisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } });

  await page.goto('/stock-control');
  const box = page.getByPlaceholder(/\(Enter\)/);
  await box.fill(stockSku);
  await box.press('Enter');
  await expect(page.getByRole('row').filter({ hasText: stockSku })).toHaveCount(1);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV Dışa Aktar' }).click();
  const [header, row] = fs.readFileSync(await (await download).path(), 'utf8').replace(/^\uFEFF/, '').split('\r\n');
  const headers = header.split(';');
  const cells = row.split(';');
  expect(headers).toContain('"Barkod"');
  expect(cells).toHaveLength(headers.length);
  expect(cells[headers.indexOf('"Barkod"')]).toBe(`="${barcode.code}"`);
});

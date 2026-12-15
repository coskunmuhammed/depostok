// Intent: the "CSV Dışa Aktar" file of a table keeps names starting with =, +, -, @ from running as a
// formula when a spreadsheet opens it, and keeps quotes inside their cell.
import { test, expect } from '@playwright/test';
import fs from 'fs';

const sku = `CSV-${Date.now().toString(36).toUpperCase()}`;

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

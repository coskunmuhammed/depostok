// Intent: on the mobile goods receipt screen a line added by barcode carries the product's name, the variant's
// SKU and its unit cost; a user who cannot see costs types the unit cost, and the screen never books 0 in its place.
import { test, expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { PermissionCode } from '../../src/lib/permissions';

const prisma = new PrismaClient();
const run = Date.now().toString(36).toUpperCase();

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function tenantId() {
  return (await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } })).id;
}

/** A warehouse of its own with one shelf, so the test reads only the stock its receipt put there. */
async function makeWarehouse(name: string) {
  const tenant = await tenantId();
  const branch = await prisma.branch.findFirstOrThrow({ where: { tenantId: tenant } });
  return prisma.warehouse.create({
    data: {
      tenantId: tenant,
      branchId: branch.id,
      name: `Mal Kabul ${name} ${run}`,
      code: `MK-${name}-${run}`,
      locations: {
        create: { tenantId: tenant, zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01-01-01', barcode: `LOC-MK-${name}-${run}` },
      },
    },
    include: { locations: true },
  });
}

/** A product created through the app's own routes, with one variant per size and each variant's barcode. */
async function makeProduct(request: APIRequestContext, name: string, purchasePrice: number, sizes: string[]) {
  const product = await (await request.post('/api/product', {
    data: { name: `Keten Pantolon ${name} ${run}`, mainSku: `PNT-${name}-${run}`, purchasePrice, salePrice: 650 },
  })).json();
  const generated = await (await request.post('/api/product/generate-variants', {
    data: { productId: product.data.id, sizes, colors: ['Bej'] },
  })).json();
  const variants = await Promise.all(
    sizes.map(async (size) => {
      const variant = generated.data.find((v: { size: string }) => v.size === size);
      const barcode = await prisma.barcode.findFirstOrThrow({ where: { variantId: variant.id } });
      return { id: variant.id as string, sku: variant.variantSku as string, barcode: barcode.code };
    })
  );
  return { name: product.data.name as string, variants };
}

async function makeSupplier(request: APIRequestContext, name: string) {
  const supplier = await (await request.post('/api/supplier', { data: { company: `Ege Tekstil ${name} ${run}` } })).json();
  return supplier.data.company as string;
}

/** A new user of the seeded store holding exactly `permissions`, signed in on a page of their own. */
async function signedIn(browser: Browser, baseURL: string | undefined, permissions: PermissionCode[]) {
  const password = 'Depo-Sifresi-7!';
  const email = `mal-kabul-${run.toLowerCase()}@didimkiyi.com`;
  await prisma.user.create({
    data: {
      tenantId: await tenantId(),
      name: 'Murat Kaya',
      email,
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: false,
      userPermissions: { create: permissions.map((code) => ({ permission: { connect: { code } } })) },
    },
  });
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBe(true);
  return context.newPage();
}

async function startReceipt(page: Page, supplier: string, warehouse: string, deliveryNote: string) {
  await page.goto('/mobile/receive');
  await page.getByLabel('Tedarikçi Firma *').selectOption({ label: supplier });
  await page.getByLabel('Depo *').selectOption({ label: warehouse });
  await page.getByLabel('İrsaliye Belge Numarası *').fill(deliveryNote);
}

async function scan(page: Page, barcode: string) {
  const box = page.getByPlaceholder('Barkod Okutun veya Yazın...');
  await box.fill(barcode);
  await box.press('Enter');
  await expect(box).toHaveValue('');
}

const receiptItems = (deliveryNoteNumber: string) =>
  prisma.goodsReceiptItem.findMany({ where: { receipt: { deliveryNoteNumber } }, include: { receipt: true } });

const stockAt = async (variantId: string, locationId: string) =>
  (await prisma.stockBalance.findUnique({ where: { locationId_variantId: { locationId, variantId } } }))?.quantity ?? 0;

test('a scanned line carries the name, SKU and recorded cost, and the receipt is booked at that cost', async ({ page, request }) => {
  const warehouse = await makeWarehouse('YON');
  const shelf = warehouse.locations[0].id;
  const supplier = await makeSupplier(request, 'YON');
  const product = await makeProduct(request, 'YON', 240, ['M', 'L']);
  const [medium, large] = product.variants;
  // A variant's own cost comes before the product's purchase price, as the stock ledger reads them.
  await prisma.productVariant.update({ where: { id: large.id }, data: { costPrice: 230 } });
  const deliveryNote = `IRS-YON-${run}`;

  await startReceipt(page, supplier, warehouse.name, deliveryNote);
  await scan(page, medium.barcode);
  await scan(page, medium.barcode);
  await scan(page, large.barcode);

  const mediumLine = page.getByRole('group', { name: `${product.name} ${medium.sku}` });
  const largeLine = page.getByRole('group', { name: `${product.name} ${large.sku}` });
  await expect(mediumLine).toContainText('2 Adet');
  await expect(mediumLine.getByLabel('Birim Maliyet (₺) *')).toHaveValue('240');
  await expect(largeLine).toContainText('1 Adet');
  await expect(largeLine.getByLabel('Birim Maliyet (₺) *')).toHaveValue('230');

  await page.getByRole('button', { name: 'İrsaliye Mal Kabulünü Kesinleştir' }).click();
  await expect(page.getByText(/Mal kabul başarıyla kesinleştirildi/)).toBeVisible();

  const items = await receiptItems(deliveryNote);
  expect(items.map((i) => [i.variantId, i.acceptedQuantity, Number(i.unitCostSnapshot)]).sort()).toEqual(
    [[medium.id, 2, 240], [large.id, 1, 230]].sort()
  );
  expect(items[0].receipt.status).toBe('COMPLETED');
  expect(await stockAt(medium.id, shelf)).toBe(2);
  expect(await stockAt(large.id, shelf)).toBe(1);
});

test('a user who cannot see costs types the unit cost, and an empty cost books nothing', async ({ request, browser, baseURL }) => {
  const warehouse = await makeWarehouse('MDR');
  const shelf = warehouse.locations[0].id;
  const supplier = await makeSupplier(request, 'MDR');
  const product = await makeProduct(request, 'MDR', 240, ['M']);
  const [medium] = product.variants;
  const deliveryNote = `IRS-MDR-${run}`;
  // What the screen needs to receive goods without a purchase order, and no COST_VIEW.
  const page = await signedIn(browser, baseURL, ['PRODUCT_VIEW', 'STOCK_VIEW', 'STOCK_RECEIVE', 'SUPPLIER_MANAGE']);

  try {
    await startReceipt(page, supplier, warehouse.name, deliveryNote);
    await scan(page, medium.barcode);

    const line = page.getByRole('group', { name: `${product.name} ${medium.sku}` });
    const cost = line.getByLabel('Birim Maliyet (₺) *');
    await expect(cost).toHaveValue('');
    await expect(line).toContainText('Maliyeti görme yetkiniz yok. İrsaliyedeki birim fiyatı yazın.');

    await page.getByRole('button', { name: 'İrsaliye Mal Kabulünü Kesinleştir' }).click();
    await expect(page.getByText(`Birim maliyeti eksik ya da hatalı kalem var: ${product.name}.`, { exact: false })).toBeVisible();
    expect(await prisma.goodsReceipt.count({ where: { deliveryNoteNumber: deliveryNote } })).toBe(0);

    // Typed key by key with a comma, as a Turkish delivery note writes it: a number box in an English-language
    // browser reads these keys as 15250.
    await cost.pressSequentially('152,50');
    await page.getByRole('button', { name: 'İrsaliye Mal Kabulünü Kesinleştir' }).click();
    await expect(page.getByText(/Mal kabul başarıyla kesinleştirildi/)).toBeVisible();

    const items = await receiptItems(deliveryNote);
    expect(items.map((i) => [i.variantId, i.acceptedQuantity, Number(i.unitCostSnapshot)])).toEqual([[medium.id, 1, 152.5]]);
    expect(await stockAt(medium.id, shelf)).toBe(1);
  } finally {
    await page.context().close();
  }
});

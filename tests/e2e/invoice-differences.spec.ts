// Intent: clicking an invoice shows which line differs from its order, in what way and by how many lira, with
// the invoiced and the expected value side by side (the approved invoice mismatch plan, part 1).
import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { requireEnv } from '../support/env';

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function data(response: Awaited<ReturnType<APIRequestContext['get']>>) {
  const body: any = await response.json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  return body.data;
}

// An approved and fully received order: 10 shirts at 180 with 100 off the line, unless `shirtLine` orders them
// otherwise, and 5 shorts at 90, VAT 20%.
async function receivedOrder(api: APIRequestContext, shirtLine = { orderedQuantity: 10, unitCost: 180, discountAmount: 100 }) {
  const supplier = await data(await api.post('/api/supplier', { data: { company: `Ege Tekstil ${unique()}` } }));
  const warehouses = await data(await api.get('/api/v1/warehouses'));
  const warehouse = warehouses.find((w: any) => w.code === 'DEPO-MAIN');
  const locations = await data(await api.get(`/api/location?warehouseId=${warehouse.id}`));
  const location = locations.find((l: any) => l.code === 'A-01-01-01');

  const variant = async (name: string, color: string, cost: number) => {
    const product = await data(
      await api.post('/api/product', { data: { name, mainSku: `FRK-${unique()}`, purchasePrice: cost, salePrice: cost * 2 } })
    );
    const variants = await data(
      await api.post('/api/product/generate-variants', { data: { productId: product.id, sizes: ['M'], colors: [color] } })
    );
    return variants[0];
  };
  const shirt = await variant('Keten Gömlek', 'Beyaz', 180);
  const shorts = await variant('Kanvas Şort', 'Lacivert', 90);

  const order = await data(
    await api.post('/api/v1/purchase-orders', {
      data: {
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        items: [
          { variantId: shirt.id, ...shirtLine, vatRate: 20 },
          { variantId: shorts.id, orderedQuantity: 5, unitCost: 90, vatRate: 20 },
        ],
      },
    })
  );
  await data(await api.post(`/api/v1/purchase-orders/${order.id}/approve`));

  const lines = [shirt, shorts].map((v) => order.items.find((i: any) => i.variantId === v.id));
  const receipt = await data(
    await api.post('/api/v1/goods-receipts', {
      data: {
        supplierId: supplier.id,
        purchaseOrderId: order.id,
        warehouseId: warehouse.id,
        deliveryNoteNumber: `IRS-${unique()}`,
        items: lines.map((line: any) => ({
          variantId: line.variantId,
          purchaseOrderItemId: line.id,
          targetLocationId: location.id,
          deliveredQuantity: line.orderedQuantity,
          acceptedQuantity: line.orderedQuantity,
          unitCostSnapshot: Number(line.unitCost),
        })),
      },
    })
  );
  await data(
    await api.post(`/api/v1/goods-receipts/${receipt.id}/complete`, { headers: { 'x-idempotency-key': `E2E-${receipt.id}` } })
  );
  const received = (await data(await api.get('/api/v1/goods-receipts'))).find((r: any) => r.id === receipt.id);

  return { supplier, order, receipt: received, lines };
}

/** Records an invoice for the order as billed line by line; `shirtAs` changes what the shirt line charges. */
async function invoice(
  api: APIRequestContext,
  o: Awaited<ReturnType<typeof receivedOrder>>,
  shirtAs: { invoicedQuantity?: number; unitPrice?: number; discountAmount?: number; vatRate?: number },
  { match = true } = {}
) {
  const number = `FTR-${unique()}`;
  const created = await data(
    await api.post('/api/v1/invoices', {
      data: {
        supplierInvoiceNumber: number,
        supplierId: o.supplier.id,
        purchaseOrderId: o.order.id,
        goodsReceiptId: o.receipt.id,
        invoiceDate: '2026-12-14',
        items: o.lines.map((line: any, index: number) => ({
          variantId: line.variantId,
          purchaseOrderItemId: line.id,
          goodsReceiptItemId: o.receipt.items.find((i: any) => i.variantId === line.variantId).id,
          invoicedQuantity: line.orderedQuantity,
          unitPrice: Number(line.unitCost),
          vatRate: 20,
          ...(index === 0 ? shirtAs : {}),
        })),
      },
    })
  );
  if (match) await data(await api.post(`/api/v1/invoices/${created.id}/match`));
  return { id: created.id as string, number };
}

const listRow = (page: Page, number: string) => page.getByRole('row').filter({ hasText: number });

async function openPanel(page: Page, number: string) {
  await page.goto('/invoices');
  // The supplier cell, not the number button: the whole row opens the panel.
  await listRow(page, number).getByRole('cell').nth(1).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('heading', { name: number })).toBeVisible();
  return panel;
}

function line(panel: Locator, product: string) {
  const cells = panel.getByRole('row').filter({ hasText: product }).getByRole('cell');
  return {
    quantity: cells.nth(0),
    price: cells.nth(1),
    discount: cells.nth(2),
    vat: cells.nth(3),
    total: cells.nth(4),
    difference: cells.nth(5),
  };
}

/** A cell shows the invoiced value over the expected one, then any `more` lines, and is marked or not. */
async function expectCell(cell: Locator, invoiced: string, expected: string, marked: boolean, ...more: string[]) {
  await expect(cell.locator('div')).toHaveText([invoiced, expected, ...more]);
  if (marked) await expect(cell).toHaveAttribute('data-differs', 'true');
  else await expect(cell).not.toHaveAttribute('data-differs');
}

const headline = (panel: Locator, label: string) => panel.getByText(label, { exact: true }).locator('..');

test('an invoice that drops the order discount shows the discount, the price difference and +120,00 on its line', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const billed = await invoice(page.request, order, {});

  const panel = await openPanel(page, billed.number);

  await expect(panel).toContainText(order.supplier.company);
  await expect(panel).toContainText(order.order.orderNumber);
  await expect(panel).toContainText(order.receipt.receiptNumber);
  await expect(panel.getByText('Fiyat Farkı')).toHaveCount(2); // the invoice's status and the one line
  await expect(headline(panel, 'Toplam fark')).toContainText('+120,00 ₺');
  await expect(headline(panel, 'KDV farkı')).toContainText('0,00 ₺');

  const shirt = line(panel, 'Keten Gömlek');
  await expectCell(shirt.quantity, '10', '10', false);
  await expectCell(shirt.price, '180,00', '180,00', false);
  await expectCell(shirt.discount, '0,00', '100,00', true);
  await expectCell(shirt.vat, '%20', '%20', false);
  await expectCell(shirt.total, '2.160,00', '2.040,00', true);
  await expect(shirt.difference).toContainText('+120,00 ₺');
  await expect(shirt.difference).toContainText('Fiyat Farkı');

  const shorts = line(panel, 'Kanvas Şort');
  await expectCell(shorts.discount, '0,00', '0,00', false);
  await expectCell(shorts.total, '540,00', '540,00', false);
  await expect(shorts.difference).toHaveText('0,00 ₺Uyuşuyor');
});

test('an over-billed quantity at the wrong VAT rate is marked as quantity and VAT differences', async ({ page }) => {
  const order = await receivedOrder(page.request);
  // 110 off 11 shirts is the agreed 100 off 10, so the price agrees.
  const billed = await invoice(page.request, order, { invoicedQuantity: 11, discountAmount: 110, vatRate: 10 });

  const panel = await openPanel(page, billed.number);

  await expect(panel).toContainText('Birden Fazla Fark');
  // 2.057,00 billed against 2.040,00; 187,00 VAT charged against 374,00 at the agreed 20%.
  await expect(headline(panel, 'Toplam fark')).toContainText('+17,00 ₺');
  await expect(headline(panel, 'KDV farkı')).toContainText('-187,00 ₺');

  const shirt = line(panel, 'Keten Gömlek');
  await expectCell(shirt.quantity, '11', '10', true);
  await expectCell(shirt.discount, '110,00', '100,00', false, '11 adet için 110,00');
  await expectCell(shirt.vat, '%10', '%20', true);
  await expectCell(shirt.total, '2.057,00', '2.040,00', true);
  await expect(shirt.difference).toHaveText('+17,00 ₺Miktar FarkıKDV Farkı');
});

// The captain's choice on the discount cell: the expected 100 stays, the 110 agreed for 11 units sits under
// it, and the cell is marked by the same rule as the price difference label.
test('a discount that falls short of the invoiced quantity is marked, with the amount agreed for that quantity', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const billed = await invoice(page.request, order, { invoicedQuantity: 11, discountAmount: 100 });

  const panel = await openPanel(page, billed.number);

  const shirt = line(panel, 'Keten Gömlek');
  await expectCell(shirt.discount, '100,00', '100,00', true, '11 adet için 110,00');
  await expect(shirt.difference).toHaveText('+216,00 ₺Miktar FarkıFiyat Farkı');
  await expectCell(line(panel, 'Kanvas Şort').discount, '0,00', '0,00', false);
});

// A kurus on the unit price is within its own tolerance; over 1000 units it makes the invoice a price mismatch.
test('a line whose small unit price difference adds up over its quantity is marked as a price difference', async ({ page }) => {
  const order = await receivedOrder(page.request, { orderedQuantity: 1000, unitCost: 45, discountAmount: 0 });
  const billed = await invoice(page.request, order, { unitPrice: 45.01 });

  const panel = await openPanel(page, billed.number);

  await expect(panel.getByText('Fiyat Farkı')).toHaveCount(2); // the invoice's status and the one line
  const shirt = line(panel, 'Keten Gömlek');
  await expectCell(shirt.price, '45,01', '45,00', true);
  await expect(shirt.difference).toHaveText('+12,00 ₺Fiyat Farkı');
  await expect(line(panel, 'Kanvas Şort').difference).toHaveText('0,00 ₺Uyuşuyor');
});

test('a match record written before lines carried their ids pairs them by product variant', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const billed = await invoice(page.request, order, {});

  // The record as it was written before, with its lines in the other order so that pairing by position would
  // put each product's expected values on the other.
  const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
  try {
    const snapshot = await db.matchResultSnapshot.findUniqueOrThrow({ where: { invoiceId: billed.id } });
    const details = (snapshot.details as any[])
      .map(({ invoiceItemId, invoicedDiscount, expectedDiscount, agreedDiscount, netPriceDiff, ...old }) => old)
      .sort((a, b) => a.expectedPrice - b.expectedPrice);
    await db.matchResultSnapshot.update({ where: { id: snapshot.id }, data: { details } });
  } finally {
    await db.$disconnect();
  }

  const panel = await openPanel(page, billed.number);

  await expect(panel).toContainText('Bu eski eşleştirme kaydında beklenen iskonto yok; listedeki «Yeniden Eşleştir»');
  const shirt = line(panel, 'Keten Gömlek');
  await expectCell(shirt.price, '180,00', '180,00', false);
  await expectCell(shirt.discount, '0,00', '—', false);
  await expectCell(shirt.total, '2.160,00', '2.040,00', true);
  await expect(shirt.difference).toHaveText('+120,00 ₺Fiyat Farkı');
  const shorts = line(panel, 'Kanvas Şort');
  await expectCell(shorts.price, '90,00', '90,00', false);
  await expect(shorts.difference).toHaveText('0,00 ₺Uyuşuyor');
});

test('an old record of a matched invoice does not offer the rematch that is refused for it', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const source = await invoice(page.request, order, { discountAmount: 100 });
  const billed = await invoice(page.request, order, { discountAmount: 100 }, { match: false });

  // The database refuses to rewrite a matched record, so the old form is written as a new record.
  const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
  try {
    const { id, invoiceId, details, policySnapshot, ...snapshot } = await db.matchResultSnapshot.findUniqueOrThrow({
      where: { invoiceId: source.id },
    });
    await db.matchResultSnapshot.create({
      data: {
        ...snapshot,
        invoiceId: billed.id,
        policySnapshot: policySnapshot as object,
        details: (details as any[]).map(
          ({ invoiceItemId, invoicedDiscount, expectedDiscount, agreedDiscount, netPriceDiff, ...old }) => old
        ),
      },
    });
    await db.invoiceRecord.update({ where: { id: billed.id }, data: { status: 'MATCHED' } });
  } finally {
    await db.$disconnect();
  }

  const panel = await openPanel(page, billed.number);

  await expect(panel).toContainText('Bu eski eşleştirme kaydında beklenen iskonto yok');
  await expect(panel).not.toContainText('Yeniden Eşleştir');
});

test('an unmatched invoice says so, and rematching from the list does not open the panel', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const billed = await invoice(page.request, order, {}, { match: false });

  const panel = await openPanel(page, billed.number);
  await expect(panel).toContainText('Bu fatura henüz eşleştirilmedi');
  await expectCell(line(panel, 'Keten Gömlek').discount, '0,00', '—', false);
  await panel.getByRole('button').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await listRow(page, billed.number).getByRole('button', { name: 'Yeniden Eşleştir' }).click();
  await expect(listRow(page, billed.number)).toContainText('Fiyat Farkı');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The number is a button, so the keyboard opens the panel too.
  await listRow(page, billed.number).getByRole('button', { name: billed.number }).press('Enter');
  await expect(page.getByRole('dialog')).toContainText('+120,00 ₺');
});

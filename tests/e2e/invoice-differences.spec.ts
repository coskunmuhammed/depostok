// Intent: clicking an invoice shows which line differs from its order, in what way and by how many lira, with
// the invoiced and the expected value side by side (the approved invoice mismatch plan, part 1).
import { test, expect, type Locator } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { requireEnv } from '../support/env';
import { invoice, listRow, openPanel, receivedOrder } from '../support/invoices-e2e';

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

  // A difference is approved or rejected, not rematched, so the notice points at no rematch button.
  await expect(panel).toContainText('Bu eski eşleştirme kaydında beklenen iskonto yok.');
  await expect(panel).not.toContainText('Yeniden Eşleştir');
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
  await panel.getByRole('button', { name: 'Kapat' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await listRow(page, billed.number).getByRole('button', { name: 'Yeniden Eşleştir' }).click();
  await expect(listRow(page, billed.number)).toContainText('Fiyat Farkı');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The number is a button, so the keyboard opens the panel too.
  await listRow(page, billed.number).getByRole('button', { name: billed.number }).press('Enter');
  await expect(page.getByRole('dialog')).toContainText('+120,00 ₺');
});

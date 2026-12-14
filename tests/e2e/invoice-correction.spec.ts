// Intent: from the invoice's detail panel, someone holding INVOICE_MATCH_MANAGE corrects a wrongly entered
// invoice and sees it matched again, or cancels it with a reason and records its number anew; the wizard says
// when the goods receipt was billed before (the approved invoice mismatch plan, part 3).
import { test, expect, type Page } from '@playwright/test';
import { clickAndAwaitResponse } from '../support/await-response';
import { invoice, listRow, openPanel, receivedOrder } from '../support/invoices-e2e';

const correctOrCancel = (page: Page) => page.getByRole('dialog').getByRole('button', { name: /^(Faturayı düzelt|İptal et)$/ });
const next = (page: Page) => page.getByRole('button', { name: 'İleri →' }).click();

test('a missing discount is entered on the recorded invoice, which then matches', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const billed = await invoice(page.request, order, {});
  const panel = await openPanel(page, billed.number);
  await expect(panel).toContainText('+120,00 ₺');

  await panel.getByRole('button', { name: 'Faturayı düzelt' }).click();
  await expect(page.getByRole('heading', { name: 'Faturayı Düzelt' })).toBeVisible();
  await next(page);
  await expect(page.getByLabel('Fatura Numarası')).toHaveValue(billed.number);
  await expect(page.getByLabel('Fatura Tarihi')).toHaveValue('2026-12-14');
  await next(page);
  await expect(page.getByLabel(/^Fatura Miktarı: Keten Gömlek/)).toHaveValue('10');
  await expect(page.getByLabel(/^Birim Fiyat \(₺\): Keten Gömlek/)).toHaveValue('180');
  await expect(page.getByLabel(/^KDV Oranı \(%\): Keten Gömlek/)).toHaveValue('20');
  await page.getByRole('button', { name: /^İskonto ekle: Keten Gömlek/ }).click();
  await page.getByLabel(/^Satır İskontosu \(₺\): Keten Gömlek/).fill('100');
  await next(page);
  // 2040 for the shirts and 540 for the shorts.
  await expect(page.getByText('KDV Dahil Toplam:')).toContainText('2.580,00');

  await clickAndAwaitResponse(page, 'PUT', new RegExp(`/api/v1/invoices/${billed.id}$`), () =>
    page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click()
  );

  // The panel returns with the new match.
  await expect(panel.getByText('Eşleşti', { exact: true })).toBeVisible();
  await expect(panel).not.toContainText('+120,00 ₺');
  await expect(correctOrCancel(page)).toHaveCount(0);
  await expect(listRow(page, billed.number)).toContainText('Eşleşti');
});

test('a cancelled invoice keeps its reason, and its number is recorded again in its place', async ({ page }) => {
  const order = await receivedOrder(page.request);
  const billed = await invoice(page.request, order, {});
  const panel = await openPanel(page, billed.number);

  const cancel = panel.getByRole('button', { name: 'İptal et' });
  await expect(cancel).toBeDisabled();
  await panel.getByLabel('Gerekçe (zorunlu)').fill('Tutar yanlış girildi.');
  await clickAndAwaitResponse(page, 'POST', new RegExp(`/api/v1/invoices/${billed.id}/cancel$`), () => cancel.click());
  await expect(panel.getByRole('region', { name: 'Karar' })).toContainText('İptal eden: Didim Sistem Yöneticisi');
  await expect(panel.getByRole('region', { name: 'Karar' })).toContainText('Gerekçe: Tutar yanlış girildi.');
  await expect(correctOrCancel(page)).toHaveCount(0);
  await expect(listRow(page, billed.number)).toContainText('İptal Edildi');

  await page.goto('/invoices');
  await page.getByRole('button', { name: 'Yeni Fatura Kaydet' }).click();
  await page.getByLabel('Tamamlanmış Mal Kabul').selectOption(order.receipt.id);
  await expect(page.getByRole('status')).toContainText(`iptal edilmiş bir faturası var: ${billed.number}`);
  await next(page);
  await page.getByLabel('Fatura Numarası').fill(billed.number);
  await next(page);
  await next(page);
  const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/invoices'));
  await page.getByRole('button', { name: 'Kaydet ve Eşleştir' }).click();
  expect((await saved).status()).toBe(201);
  await expect(listRow(page, billed.number)).toHaveCount(2);

  // The newest is listed first.
  await listRow(page, billed.number).first().getByRole('cell').nth(1).click();
  await expect(page.getByRole('dialog')).toContainText(`Yerine geçtiği fatura${billed.number}`);

  // With that invoice live, the wizard warns instead.
  await page.goto('/invoices');
  await page.getByRole('button', { name: 'Yeni Fatura Kaydet' }).click();
  await page.getByLabel('Tamamlanmış Mal Kabul').selectOption(order.receipt.id);
  await expect(page.getByRole('status')).toContainText(`zaten bir faturası var: ${billed.number}`);
  await expect(page.getByRole('status')).toHaveCount(1);
});

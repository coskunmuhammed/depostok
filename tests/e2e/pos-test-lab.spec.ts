import { test, expect } from '@playwright/test';

test.describe('POS Test Lab & Sandbox E2E Automated Test Suite', () => {
  test('POS Test Lab Shell, Readiness Check & Barcode Diagnostics', async ({ page }) => {
    // 1. Visit POS Test Lab Page
    await page.goto('/pos/test-lab');
    await expect(page.locator('h2')).toContainText('TEST MODU — GERÇEK SATIŞ VE STOK ETKİLENMEZ');
    await page.screenshot({ path: 'tests/e2e/screenshots/pos_test_lab_shell.png' });

    // 2. Check Pilot Readiness Tab
    // The readiness tab has two h3 headings; the first one is the overall pilot status.
    await expect(page.locator('h3').first()).toContainText('Mağaza Pilotuna Hazır');

    // 3. Switch to Barcode Test Panel
    await page.click('button:has-text("Barkod Test Paneli")');
    await expect(page.locator('h3').filter({ hasText: 'Barkod Teşhis Paneli' })).toBeVisible();

    // 4. Click Preset Barcode Button
    await page.click('button:has-text("Normal Stoklu Ürün")');
    await page.screenshot({ path: 'tests/e2e/screenshots/pos_test_lab_barcode.png' });

    // 5. Switch to Concurrency Simulator
    await page.click('button:has-text("Eşzamanlı Kasa (Concurrency)")');
    await expect(page.locator('h3').filter({ hasText: 'Eşzamanlı İki Kasa Son Ürün Çakışma Testi' })).toBeVisible();
    await page.screenshot({ path: 'tests/e2e/screenshots/pos_test_lab_concurrency.png' });

    // 6. Switch to Receipt Tester
    await page.click('button:has-text("Fiş Önizleme Tester")');
    await expect(page.locator('pre')).toContainText('*** TEST / GEÇERSİZ SATIŞ BELGESİ ***');
    await page.screenshot({ path: 'tests/e2e/screenshots/pos_test_lab_receipt.png' });
  });
});

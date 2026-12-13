import { test, expect } from '@playwright/test';

test.describe('Phase 6.3 Retail Sales / POS Terminal Playwright E2E Suite', () => {
  const viewports = [
    { width: 1366, height: 768, label: '1366x768' },
    { width: 1920, height: 1080, label: '1920x1080' },
    { width: 1024, height: 768, label: '1024x768' },
  ];

  for (const vp of viewports) {
    test(`POS Terminal Workflow at ${vp.label} resolution`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      // 1. Navigate to POS terminal page
      await page.goto('/pos');

      // 2. Verify POS Terminal Page Loaded
      await expect(page.locator('h1')).toContainText('MAĞAZA KASA TERMINALI');

      // Take viewport screenshot
      await page.screenshot({ path: `tests/e2e/screenshots/pos_${vp.label}.png` });

      // 3. Open Kasa Session Modal if session is closed. A session left open by an
      // earlier viewport run shows "Kasa Kapat" instead, so reuse it rather than reopen.
      // The header shows "Kasa Aç" until the session status has loaded, so wait for the page to settle first.
      await page.waitForLoadState('networkidle');
      const openSessionBtn = page.locator('button:has-text("Kasa Aç")');
      const closeSessionBtn = page.locator('button:has-text("Kasa Kapat")');
      if (await closeSessionBtn.count() === 0 && await openSessionBtn.isVisible()) {
        await openSessionBtn.click();
        // The opening cash field is a decimal text input (inputMode="decimal"), not type="number".
        await page.getByPlaceholder('Açılış kasa parası').fill('500');
        await page.click('button:has-text("Kasa Oturumunu Başlat")');
      }

      // 4. Verify Active Session Status Badge
      await expect(page.locator('text=OTURUM AÇIK')).toBeVisible();

      // 5. Price Lookup Mode (F3 -> Fiyat Gör)
      const priceLookupBtn = page.locator('button:has-text("F3 Fiyat Gör")');
      if (await priceLookupBtn.isVisible()) {
        await priceLookupBtn.click();
        await page.screenshot({ path: `tests/e2e/screenshots/pos_price_lookup_${vp.label}.png` });
        await page.keyboard.press('Escape');
      }

      // 6. Click Product Search (F2)
      await page.click('button:has-text("Ürün Ara (F2)")');
      await expect(page.locator('h3:has-text("HIZLI ÜRÜN ARAMA")')).toBeVisible();

      // Search and select product
      await page.fill('input[placeholder*="Ürün adı"]', 'Tişört');
      await page.waitForTimeout(300);

      // If search results appear, click first item
      const firstResult = page.locator('div:has-text("Tişört")').first();
      if (await firstResult.isVisible()) {
        await firstResult.click();
      } else {
        await page.keyboard.press('Escape');
      }

      // 7. Complete Sale Button Click
      const completeBtn = page.locator('button:has-text("SATIŞI TAMAMLA")');
      if (await completeBtn.isEnabled()) {
        await completeBtn.click();

        // Verify Payment Modal
        await expect(page.locator('h3:has-text("ÖDEME AL VE SATIŞI TAMAMLA")')).toBeVisible();

        // Select Cash payment preset
        await page.click('button:has-text("Nakit")');
        await page.screenshot({ path: `tests/e2e/screenshots/pos_payment_${vp.label}.png` });
        await page.click('button:has-text("Onayla ve Satışı Tamamla")');

        // Verify Receipt Modal opens
        await expect(page.locator('h3:has-text("SATIŞ TAMAMLANDI")')).toBeVisible();
        await page.screenshot({ path: `tests/e2e/screenshots/pos_receipt_${vp.label}.png` });
      }
    });
  }
});

// Intent (the captain's ask): products load from a file with a preview, and a manager gets a PIN on the
// users screen. The screens' own wiring: the file upload and the PIN form.
import { test, expect } from '@playwright/test';
import { clickAndAwaitResponse } from '../support/await-response';

const run = Date.now().toString().slice(-8);

test('import screen: a previewed file is imported and a second preview finds nothing new', async ({ page }) => {
  const file = {
    name: 'urunler.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`Ürün Kodu;Ürün Adı;Beden;Renk;Alış Fiyatı;Satış Fiyatı\nE2E-${run};Keten Gömlek;M;Beyaz;210,50;549,90\n`),
  };
  await page.goto('/import');
  await page.locator('input[type=file]').setInputFiles(file);
  const send = (button: string) =>
    clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/import\/products$/, () => page.getByRole('button', { name: button }).click());

  await send('Önizle');
  await expect(page.getByRole('status')).toHaveText('Önizleme: henüz hiçbir kayıt yazılmadı.');

  await send('İçe Aktar');
  await expect(page.getByRole('status')).toHaveText('İçe aktarma tamamlandı.');
  await expect(page.getByRole('row', { name: new RegExp(`E2E-${run}`) })).toContainText('Yeni çeşit, barkod otomatik verildi');

  await send('Önizle');
  await expect(page.getByRole('status')).toHaveText('Aktarılacak yeni bir şey yok.');
});

test('users screen: a manager is given a PIN', async ({ page }) => {
  const email = `pin-${run}@didimkiyi.test`;
  const created = await page.request.post('/api/users', {
    data: { name: `Müdür ${run}`, email, password: 'Mudur-Sifresi-7', roleName: 'MANAGER' },
  });
  expect(created.ok()).toBe(true);

  await page.goto('/users');
  const row = page.getByRole('row', { name: new RegExp(email) });
  await row.getByRole('button', { name: 'PIN Ata' }).click();
  await page.getByLabel('Yeni PIN', { exact: true }).fill(run);
  await page.getByLabel('Yeni PIN (tekrar)').fill(run);
  await clickAndAwaitResponse(page, 'PUT', /^\/api\/v1\/users\/[^/]+\/pin$/, () =>
    page.getByRole('button', { name: "PIN'i Kaydet" }).click()
  );
  await expect(row.getByRole('button', { name: 'PIN Değiştir' })).toBeVisible();
});

// Intent (the captain's ruling): the administrator adds and removes what a role can do.
test('role screen: a ticked permission is still ticked after reload, and can be removed again', async ({ page }) => {
  await page.goto('/users');
  await page.getByRole('link', { name: 'Rol yetkileri', exact: true }).click();
  const open = () => page.getByRole('button', { name: 'Sayım personeli' }).click();
  const box = page.getByRole('checkbox', { name: 'Denetim kayıtlarını görme' });
  const save = async () => {
    await clickAndAwaitResponse(page, 'PUT', /^\/api\/v1\/roles\/[^/]+$/, () =>
      page.getByRole('button', { name: 'Yetkileri Kaydet' }).click()
    );
    await expect(page.getByRole('status')).toContainText('Kaydedildi');
  };

  await open();
  await box.check();
  await save();
  await page.reload();
  await open();
  await expect(box).toBeChecked();

  await box.uncheck();
  await save();
  await page.reload();
  await open();
  await expect(box).not.toBeChecked();
});

// Intent (the task's ask): a store adds a quarantine shelf to a warehouse from the shelf section of Settings. It is
// listed as not sellable, and it is not offered as the shelf a register sells from.
test('shelf section: a quarantine shelf is added and is not offered as a register shelf', async ({ page }) => {
  const warehouses = (await (await page.request.get('/api/v1/warehouses')).json()).data;
  const depot = warehouses.find((w: any) => w.code === 'DEPO-MAIN');
  const code = `K-${run}-01-01`;

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Şube, Depo ve Kasa' }).click();
  const form = page.getByRole('form', { name: 'Yeni raf' });
  const purpose = form.getByRole('combobox', { name: 'Raf türü' });
  await expect(purpose).toHaveValue('GENERAL');
  await form.getByRole('combobox', { name: 'Depo' }).selectOption(depot.id);
  await form.getByRole('textbox', { name: 'Bölge' }).fill('K');
  await form.getByRole('textbox', { name: 'Koridor' }).fill(run);
  await form.getByRole('textbox', { name: /^Raf/ }).fill('01');
  await form.getByRole('textbox', { name: 'Kat' }).fill('01');
  await purpose.selectOption('QUARANTINE');
  await clickAndAwaitResponse(page, 'POST', /^\/api\/location$/, () => form.getByRole('button', { name: 'Raf Ekle' }).click());

  await expect(page.getByRole('listitem').filter({ hasText: code })).toContainText('Didim Ana Depo · barkod LOC-DEPO-MAIN-' + code + ' · Karantina (satılamaz)');
  // The next shelf added is a normal one unless the person picks otherwise.
  await expect(purpose).toHaveValue('GENERAL');

  const registerShelf = page.getByRole('form', { name: 'Yeni kasa' }).getByRole('combobox', { name: 'Satışın düşeceği raf' });
  await expect(registerShelf.locator('option', { hasText: 'Didim Ana Depo / A-01-01-01' })).toHaveCount(1);
  await expect(registerShelf.locator('option', { hasText: `Didim Ana Depo / ${code}` })).toHaveCount(0);
});

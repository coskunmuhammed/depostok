// Intent: the panel is in Turkish, so the codes behind statuses, types and recorded actions are shown by
// Turkish names, while the API and the database keep the codes.
import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function data(response: { json(): Promise<unknown> }) {
  const body: any = await response.json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  return body.data;
}

test('campaign list names the campaign status and type in Turkish', async ({ page }) => {
  const name = `Bahar İndirimi ${unique()}`;
  await data(
    await page.request.post('/api/v1/campaigns', {
      data: { name, code: `BHR${Date.now()}`, type: 'PERCENT_DISCOUNT', priority: 1, rules: {}, actions: { percent: 10 } },
    })
  );

  await page.goto('/campaigns');
  // Each card is the innermost block that holds both the campaign name and its type line.
  const card = page.locator('div').filter({ hasText: name }).filter({ hasText: 'Kampanya Tipi:' }).last();
  await expect(card).toContainText('Aktif');
  await expect(card).toContainText('Yüzde İndirim');
  await expect(card).not.toContainText('ACTIVE');
  await expect(card).not.toContainText('PERCENT_DISCOUNT');
});

test('audit log names an action in Turkish, finds it by that name and filters by the unchanged code', async ({ page }) => {
  const supplier = await data(await page.request.post('/api/supplier', { data: { company: `Ege Tekstil ${unique()}` } }));

  const listed = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().includes('/api/audit-logs'));
  await page.goto('/audit-logs');
  expect((await listed).ok()).toBe(true);
  const row = page.getByRole('row').filter({ hasText: supplier.id });
  await expect(row).toContainText('Tedarikçi Oluşturuldu');
  await expect(row).not.toContainText('SUPPLIER_CREATE');
  await expect(row).not.toContainText('Supplier');

  // The search box takes the name as shown on screen.
  const search = page.getByPlaceholder('İşlem türü, nesne adı veya ID ile arayın (Enter)...');
  await search.fill('tedarikçi oluşturuldu');
  const searched = page.waitForResponse((r) => r.url().includes('/api/audit-logs?search='));
  await search.press('Enter');
  const found = await data(await searched);
  expect(found.length).toBeGreaterThan(0);
  expect(found.every((log: any) => log.action === 'SUPPLIER_CREATE')).toBe(true);
  await expect(row).toBeVisible();

  // The filter shows the Turkish name and still asks the API for the stored code.
  await search.fill('');
  const filtered = page.waitForRequest((r) => r.url().includes('/api/audit-logs?'));
  await page.getByRole('combobox').filter({ hasText: 'Tüm İşlem Tipleri' }).selectOption({ label: 'Tedarikçi Oluşturuldu' });
  expect(new URL((await filtered).url()).searchParams.get('action')).toBe('SUPPLIER_CREATE');
  await expect(row).toBeVisible();
});

// One role keeps one name: the top bar and the users screen read the same table the role permissions screen uses.
test('a role has the same Turkish name in the top bar and on the users screen', async ({ page, browser, baseURL }) => {
  const name = `Selin Kaya ${unique()}`;
  const email = `mudur-${unique()}@example.com`;
  const password = `Ilk-Sifre-${unique()}`;
  const user = await data(await page.request.post('/api/users', { data: { name, email, password, roleName: 'MANAGER' } }));

  await page.goto('/users');
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('Mağaza müdürü');
  await expect(row).not.toContainText('MANAGER');

  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    expect((await context.request.post('/api/auth/login', { data: { email, password } })).ok()).toBeTruthy();
    const changed = await context.request.post('/api/auth/change-password', {
      data: { currentPassword: password, newPassword: `Yeni-Sifre-${unique()}` },
    });
    expect(changed.ok(), await changed.text()).toBeTruthy();

    const own = await context.newPage();
    await own.goto('/');
    await expect(own.locator('header').getByText('Mağaza müdürü', { exact: true })).toBeVisible();
  } finally {
    await context.close();
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
  }
});

// Intent: the headings, buttons and labels a review of the panel found in English read in Turkish.

test('the product table offers its CSV export in Turkish and the button still downloads the list', async ({ page }) => {
  await page.goto('/products');
  const exportButton = page.getByRole('button', { name: 'CSV Dışa Aktar' });
  await expect(exportButton).toBeVisible();
  await expect(page.getByText('Export CSV')).toHaveCount(0);

  // The table exports only the rows it holds, so wait for the product list to arrive.
  await expect(page.getByRole('row').filter({ has: page.getByRole('cell') }).first()).toBeVisible();
  const download = page.waitForEvent('download');
  await exportButton.click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
});

test('the users screen describes role checks and sessions in Turkish', async ({ page }) => {
  await page.goto('/users');
  await expect(page.getByText('Rol Denetimi Etkin', { exact: true })).toBeVisible();
  await expect(page.getByText('Oturumlar imzayla korunur', { exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('RBAC');
  await expect(page.locator('body')).not.toContainText('JWT Session');
});

test('a campaign card labels its priority in Turkish', async ({ page }) => {
  const name = `Yaz İndirimi ${unique()}`;
  await data(
    await page.request.post('/api/v1/campaigns', {
      data: { name, code: `YAZ${Date.now()}`, type: 'PERCENT_DISCOUNT', priority: 3, rules: {}, actions: { percent: 15 } },
    })
  );

  await page.goto('/campaigns');
  const card = page.locator('div').filter({ hasText: name }).filter({ hasText: 'Kampanya Tipi:' }).last();
  await expect(card).toContainText('Öncelik:');
  await expect(card).not.toContainText('Priority');
});

test('the audit log screen is titled and described in Turkish', async ({ page }) => {
  await page.goto('/audit-logs');
  await expect(page.getByRole('heading', { name: 'Sistem & Operasyon Denetim Kayıtları' })).toBeVisible();
  await expect(page.getByText('Değiştirilemez', { exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Immutable|Audit Trigger|Log Akışı/);
});

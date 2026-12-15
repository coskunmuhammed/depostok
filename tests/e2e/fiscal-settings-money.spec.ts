// Intent (the ask): the sales total, cash and card boxes of a Z report typed from paper on the fiscal register
// screen, and the cash difference threshold in Settings, given "1.000" or "1,000", save 1000 or are refused
// with an example; none saves 1. The same form's Z no box, given "1.000" or "1,000", does not save Z 1: it
// takes a number typed as digits only, or refuses the entry with an example.
import { test, expect, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { clickAndAwaitResponse } from '../support/await-response';

const prisma = new PrismaClient();
const run = Date.now().toString(36).toUpperCase();
const grouped = ['1.000', '1,000'];
const THRESHOLD_KEY = 'cashDifferenceManagerApprovalThreshold';

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function tenantId() {
  return (await prisma.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } })).id;
}

/** Every request the page sends with this method to this path, so a refused click is seen to have sent none. */
function requestsTo(page: Page, method: string, path: string) {
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.method() === method && new URL(r.url()).pathname === path) sent.push(r.postData() ?? '');
  });
  return sent;
}

/** A register of the test's own with a fiscal device, so its Z reports hold only what the test typed, and its manual Z form opened. */
async function openManualZ(page: Page, code: string) {
  const tenant = await tenantId();
  const branch = await prisma.branch.findFirstOrThrow({ where: { tenantId: tenant } });
  const warehouse = await prisma.warehouse.findFirstOrThrow({ where: { tenantId: tenant }, include: { locations: true } });
  const register = await prisma.cashRegister.create({
    data: { tenantId: tenant, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: warehouse.locations[0].id, code, name: `Kasa ${code}` },
  });
  const saved = await page.request.put('/api/v1/fiscal/devices', {
    data: { registerId: register.id, serialNo: `FU${run}`.slice(0, 20), isActive: true },
  });
  expect(saved.ok()).toBe(true);
  const deviceId = (await saved.json()).data.id as string;

  await page.goto('/fiscal');
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: new RegExp(`Kasa ${code}`) }) });
  await section.getByText('Z çıktısını elle gir').click();
  return { deviceId, section };
}

test('a Z report typed from paper refuses a grouped total, cash or card and records 1000 typed without a separator', async ({ page }) => {
  const zSent = requestsTo(page, 'POST', '/api/v1/fiscal/z-report');
  const { deviceId, section } = await openManualZ(page, `ZBIN-${run}`);
  const boxes = {
    'Satış toplamı': section.getByLabel('Satış toplamı (e-Arşiv hariç)'),
    Nakit: section.getByLabel('Nakit', { exact: true }),
    Kart: section.getByLabel('Kart', { exact: true }),
  };
  await section.getByLabel('Z no').fill('41');
  const save = () => section.getByRole('button', { name: 'Karşılaştır ve kaydet' }).click();

  // Read as 1, each grouped amount below would be recorded as a Z report of 1 ₺ beside the valid boxes.
  for (const [label, box] of Object.entries(boxes)) {
    for (const [other, otherBox] of Object.entries(boxes)) if (other !== label) await otherBox.fill('1000');
    for (const typed of grouped) {
      await box.fill(typed);
      await save();
      await expect(page.getByRole('status')).toHaveText(`${label} anlaşılmadı. Tutarı rakamla, kuruşu virgülle yazın (ör. 152,50); binlik ayırıcı kullanmayın.`);
    }
  }

  await boxes['Satış toplamı'].fill('1152,50');
  await boxes.Nakit.fill('1000');
  await boxes.Kart.fill('152,50');
  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/fiscal\/z-report$/, save);
  await expect(page.getByRole('status')).toHaveText('Z raporu kaydedildi ve karşılaştırıldı.');
  const reports = await prisma.fiscalZReport.findMany({ where: { deviceId } });
  expect(reports.map((r) => r.deviceTotals)).toEqual([{ zNo: 41, total: 1152.5, cash: 1000, card: 152.5 }]);
  expect(zSent).toHaveLength(1);
});

test('a Z report typed from paper refuses a grouped Z number and records Z 1000 typed as digits', async ({ page }) => {
  const zSent = requestsTo(page, 'POST', '/api/v1/fiscal/z-report');
  const { deviceId, section } = await openManualZ(page, `ZNO-${run}`);
  await section.getByLabel('Satış toplamı (e-Arşiv hariç)').fill('1152,50');
  await section.getByLabel('Nakit', { exact: true }).fill('1000');
  await section.getByLabel('Kart', { exact: true }).fill('152,50');
  const zNo = section.getByLabel('Z no');
  const save = () => section.getByRole('button', { name: 'Karşılaştır ve kaydet' }).click();

  // Read as a number, each would be recorded as Z 1 and matched against Z 1's receipts.
  for (const typed of grouped) {
    await zNo.fill(typed);
    await save();
    await expect(page.getByRole('status')).toHaveText('Z no anlaşılmadı. Z numarasını yalnız rakamla yazın (ör. 1000); nokta ya da virgül kullanmayın.');
  }

  await zNo.fill('1000');
  await clickAndAwaitResponse(page, 'POST', /^\/api\/v1\/fiscal\/z-report$/, save);
  await expect(page.getByRole('status')).toHaveText('Z raporu kaydedildi ve karşılaştırıldı.');
  const reports = await prisma.fiscalZReport.findMany({ where: { deviceId } });
  expect(reports.map((r) => r.zNo)).toEqual([1000]);
  expect(zSent).toHaveLength(1);
});

test('the cash difference threshold refuses a grouped amount and saves 1000 typed without a separator', async ({ page }) => {
  const tenant = await tenantId();
  const where = { tenantId_key: { tenantId: tenant, key: THRESHOLD_KEY } };
  const before = await prisma.systemSetting.findUnique({ where });
  const settingsSent = requestsTo(page, 'PUT', '/api/v1/settings');
  try {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Kasa ve Satış' }).click();
    const box = page.getByLabel('Kasa farkında yönetici onayı eşiği (₺)');
    for (const typed of grouped) {
      await box.fill(typed);
      await page.getByRole('button', { name: 'Ayarları Kaydet' }).click();
      // Next's route announcer is an alert too, so the refusal is found by its words.
      await expect(page.getByRole('alert').filter({ hasText: 'Kasa farkı eşiği anlaşılmadı.' })).toHaveText(
        'Kasa farkı eşiği anlaşılmadı. Tutarı rakamla, kuruşu virgülle yazın (ör. 152,50); binlik ayırıcı kullanmayın.'
      );
    }
    expect((await prisma.systemSetting.findUnique({ where }))?.value).toBe(before?.value);

    await box.fill('1000');
    await clickAndAwaitResponse(page, 'PUT', /^\/api\/v1\/settings$/, () => page.getByRole('button', { name: 'Ayarları Kaydet' }).click());
    await expect(page.getByRole('status')).toHaveText('Ayarlar kaydedildi.');
    expect((await prisma.systemSetting.findUniqueOrThrow({ where })).value).toBe('1000');
    expect(settingsSent).toHaveLength(1);
  } finally {
    // Other specs close tills against the threshold this store had, so it is put back.
    if (before) await prisma.systemSetting.update({ where, data: { value: before.value } });
    else await prisma.systemSetting.deleteMany({ where: { tenantId: tenant, key: THRESHOLD_KEY } });
  }
});

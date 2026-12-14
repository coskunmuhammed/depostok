// Intent: from the invoice's detail panel, someone holding INVOICE_APPROVE approves or rejects a difference
// with a written reason, and the panel then says who decided, when and why (the approved invoice mismatch
// plan, part 2). Buttons follow the signed-in user's own permissions.
import { test, expect, type Browser, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { requireEnv } from '../support/env';
import { clickAndAwaitResponse } from '../support/await-response';
import { invoice, listRow, openPanel, receivedOrder } from '../support/invoices-e2e';
import type { PermissionCode } from '../../src/lib/permissions';

const PASSWORD = 'Kiyi-Sifresi-7!';

/** A new user of the seeded store, signed in on a page of their own. */
async function signedIn(browser: Browser, name: string, access: { role: string } | { permission: PermissionCode }) {
  const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
  const email = `onay-${Date.now()}-${Math.floor(Math.random() * 1000)}@didimkiyi.com`;
  try {
    const { id: tenantId } = await db.tenant.findUniqueOrThrow({ where: { code: 'DIDIM-001' } });
    const grant =
      'role' in access
        ? { userRoles: { create: { role: { connect: { tenantId_name: { tenantId, name: access.role } } } } } }
        : { userPermissions: { create: { permission: { connect: { code: access.permission } } } } };
    await db.user.create({
      data: { tenantId, name, email, passwordHash: await bcrypt.hash(PASSWORD, 10), mustChangePassword: false, ...grant },
    });
  } finally {
    await db.$disconnect();
  }
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  expect((await context.request.post('/api/auth/login', { data: { email, password: PASSWORD } })).ok()).toBe(true);
  return context.newPage();
}

const decisionButtons = (page: Page) => page.getByRole('dialog').getByRole('button', { name: /^(Farkı onayla|Reddet)$/ });

for (const decision of [
  { button: 'Farkı onayla', path: 'approve', status: 'Onaylandı', by: 'Onaylayan' },
  { button: 'Reddet', path: 'reject', status: 'Reddedildi', by: 'Reddeden' },
]) {
  test(`a manager writes a reason and presses ${decision.button} on the panel`, async ({ page, browser }) => {
    const order = await receivedOrder(page.request);
    const billed = await invoice(page.request, order, {});
    const manager = await signedIn(browser, 'Murat Kaya', { role: 'MANAGER' });

    const panel = await openPanel(manager, billed.number);
    await expect(panel).toContainText('Didim Sistem Yöneticisi'); // who recorded it
    const button = panel.getByRole('button', { name: decision.button });
    await expect(button).toBeDisabled();
    await panel.getByLabel('Gerekçe (zorunlu)').fill('   ');
    await expect(button).toBeDisabled();
    await panel.getByLabel('Gerekçe (zorunlu)').fill('Tedarikçiyle telefonda konuşuldu.');
    await clickAndAwaitResponse(manager, 'POST', new RegExp(`/api/v1/invoices/${billed.id}/${decision.path}$`), () =>
      button.click()
    );

    await expect(panel.getByRole('region', { name: 'Karar' })).toContainText(
      new RegExp(`${decision.by}: Murat Kaya · \\d{2}\\.\\d{2}\\.\\d{4} \\d{2}:\\d{2}`)
    );
    await expect(panel.getByRole('region', { name: 'Karar' })).toContainText('Gerekçe: Tedarikçiyle telefonda konuşuldu.');
    await expect(panel.getByText(decision.status, { exact: true })).toBeVisible();
    await expect(decisionButtons(manager)).toHaveCount(0);
    await expect(listRow(manager, billed.number)).toContainText(decision.status);
    await manager.context().close();
  });
}

test('the buttons drawn follow the permissions of whoever is signed in', async ({ page, browser }) => {
  const order = await receivedOrder(page.request);
  const differs = await invoice(page.request, order, {});
  const unmatched = await invoice(page.request, order, {}, { match: false });
  const rematch = (on: Page, number: string) => listRow(on, number).getByRole('button', { name: 'Yeniden Eşleştir' });
  const create = (on: Page) => on.getByRole('button', { name: 'Yeni Fatura Kaydet' });

  const recorder = await signedIn(browser, 'Ece Demir', { permission: 'INVOICE_MATCH_MANAGE' });
  await openPanel(recorder, differs.number);
  await expect(recorder.getByRole('dialog')).toContainText('+120,00 ₺');
  await expect(decisionButtons(recorder)).toHaveCount(0);
  await expect(create(recorder)).toBeVisible();
  // Only the invoice that has not been matched offers a rematch.
  await expect(rematch(recorder, unmatched.number)).toBeVisible();
  await expect(rematch(recorder, differs.number)).toHaveCount(0);

  const approver = await signedIn(browser, 'Can Yıldız', { permission: 'INVOICE_APPROVE' });
  await openPanel(approver, differs.number);
  await expect(decisionButtons(approver)).toHaveCount(2);
  await expect(create(approver)).toHaveCount(0);
  await expect(rematch(approver, unmatched.number)).toHaveCount(0);

  await recorder.context().close();
  await approver.context().close();
});

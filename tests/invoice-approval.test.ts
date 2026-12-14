// Intent (the approved invoice mismatch plan, part 2): a difference is settled only by someone holding
// INVOICE_APPROVE, with a written reason, and the match result it was decided on can no longer change.
// Real route handlers on the runtime database role, so permissions, row level security and triggers all apply.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { call, invoiceStore, type User } from './support/invoice-store';
import { prisma as runtime, runAsTenant } from '@/lib/prisma';
import * as invoices from '@/app/api/v1/invoices/route';
import * as matching from '@/app/api/v1/invoices/[id]/match/route';
import * as approving from '@/app/api/v1/invoices/[id]/approve/route';
import * as rejecting from '@/app/api/v1/invoices/[id]/reject/route';
import { getDashboardSummary } from '@/lib/services/dashboard-service';

let store: Awaited<ReturnType<typeof invoiceStore>>;
let owner: typeof store.owner;
let run: string;
let tenantId: string;
let supplierId: string;
let variantId: string;
let admin: User;
let manager: User;
let recorder: User; // records and matches invoices but may not decide them
let approver: User; // decides only

/** 10 shirts ordered at 180; the invoice bills `unitPrice` and is matched unless `match` is false. */
async function invoice(unitPrice: number, { match = true, by = admin } = {}) {
  const order = await store.order();
  const created = await call(invoices.POST, {
    user: by,
    body: {
      supplierInvoiceNumber: `FTR-${run}-${Math.floor(Math.random() * 1e6)}`,
      supplierId,
      purchaseOrderId: order.id,
      invoiceDate: '2026-12-14',
      items: [{ purchaseOrderItemId: order.items[0].id, variantId, invoicedQuantity: 10, unitPrice }],
    },
  });
  expect(created.status).toBe(201);
  const id: string = created.body.data.id;
  if (match) expect((await call(matching.POST, { user: by, id, body: {} })).status).toBe(200);
  return id;
}

const stored = (id: string) =>
  owner.invoiceRecord.findUniqueOrThrow({ where: { id }, include: { snapshot: true } });

beforeAll(async () => {
  store = await invoiceStore('APPR');
  ({ owner, run, tenantId, supplierId, variantId, admin, manager, recorder, approver } = store);
});

afterAll(async () => {
  await store.remove();
});

describe('approving or rejecting an invoice difference', () => {
  it('is refused to a user without INVOICE_APPROVE, and the invoice stays as it was', async () => {
    const id = await invoice(200);
    for (const route of [approving, rejecting]) {
      const refused = await call(route.POST, { user: recorder, id, body: { reason: 'Fiyat artışı' } });
      expect(refused.status).toBe(403);
      expect((await call(route.POST, { id, body: { reason: 'Fiyat artışı' } })).status).toBe(401);
    }
    expect(await stored(id)).toMatchObject({ status: 'PRICE_MISMATCH', decidedById: null });
  });

  it('lets a user holding only INVOICE_APPROVE read the list, without password hashes, but not record or match', async () => {
    const id = await invoice(200);
    const list = await call(invoices.GET, { user: approver });
    expect(list.status).toBe(200);
    expect(list.body.data.find((i: any) => i.id === id).createdBy).toEqual({ name: 'Selin Aydın' });
    expect((await call(matching.POST, { user: approver, id, body: {} })).status).toBe(403);
    expect((await call(invoices.POST, { user: approver, body: {} })).status).toBe(403);
  });

  it('asks for a reason that is more than blank space', async () => {
    const id = await invoice(200);
    for (const route of [approving, rejecting]) {
      for (const body of [{}, { reason: '' }, { reason: '  \n\t ' }]) {
        const refused = await call(route.POST, { user: manager, id, body });
        expect([refused.status, refused.body.error]).toEqual([400, 'Gerekçe zorunludur.']);
      }
    }
    expect((await stored(id)).status).toBe('PRICE_MISMATCH');
  });

  it('works only on an invoice with a difference', async () => {
    const agreed = await invoice(180);
    const unmatched = await invoice(200, { match: false });
    for (const [id, current] of [[agreed, 'Eşleşti'], [unmatched, 'İnceleme Bekliyor']]) {
      for (const route of [approving, rejecting]) {
        const refused = await call(route.POST, { user: manager, id, body: { reason: 'Fiyat artışı' } });
        expect([refused.status, refused.body.error]).toEqual([
          409,
          `Yalnızca fark çıkmış fatura onaylanabilir veya reddedilebilir. (Mevcut: ${current})`,
        ]);
      }
    }
    expect((await stored(agreed)).status).toBe('MATCHED');
    expect((await stored(unmatched)).status).toBe('MANUAL_REVIEW');
  });

  it.each([
    ['an approval', approving, 'APPROVED', 'INVOICE_APPROVE', 'Onaylanmış'],
    ['a rejection', rejecting, 'REJECTED', 'INVOICE_REJECT', 'Reddedilmiş'],
  ])('records %s with who, when and why, and keeps the match result', async (_, route, status, action, word) => {
    // The person who recorded the invoice may decide it; both are kept.
    const id = await invoice(200, { by: admin });
    const before = await stored(id);
    // The service, not its route: the route keeps a summary for 15 seconds.
    const errors = async () => (await runAsTenant(tenantId, () => getDashboardSummary({ tenantId }))).invoiceMatchErrors;
    const open = await errors();
    const started = Date.now();

    const decided = await call(route.POST, { user: admin, id, body: { reason: '  Tedarikçiyle konuşuldu.  ' } });
    expect(decided.status).toBe(200);

    const after = await stored(id);
    expect(after).toMatchObject({ status, createdById: admin.id, decidedById: admin.id, decisionReason: 'Tedarikçiyle konuşuldu.' });
    expect(after.decidedAt!.getTime()).toBeGreaterThanOrEqual(started);
    expect(after.snapshot).toEqual(before.snapshot);
    const audit = await owner.auditLog.findFirstOrThrow({ where: { tenantId, entityId: id, action } });
    expect(audit).toMatchObject({
      userId: admin.id,
      details: { previousStatus: 'PRICE_MISMATCH', status, reason: 'Tedarikçiyle konuşuldu.' },
    });
    expect(await errors()).toBe(open - 1);

    const rematch = await call(matching.POST, { user: admin, id, body: {} });
    expect([rematch.status, rematch.body.error]).toEqual([
      409,
      `${word} bir fatura yeniden eşleştirilemez; eşleştirme sonucu korunur.`,
    ]);
    for (const other of [approving, rejecting]) {
      expect((await call(other.POST, { user: manager, id, body: { reason: 'Yeniden' } })).status).toBe(409);
    }
    expect(await stored(id)).toEqual(after);
  });

  it('is protected by the database against the runtime role changing or removing a decided record', async () => {
    const id = await invoice(200);
    expect((await call(approving.POST, { user: manager, id, body: { reason: 'Kabul' } })).status).toBe(200);
    const before = await stored(id);

    const writes = [
      () => runtime.invoiceRecord.update({ where: { id }, data: { status: 'PRICE_MISMATCH' } }),
      () => runtime.invoiceRecord.update({ where: { id }, data: { decisionReason: 'Başka' } }),
      () => runtime.matchResultSnapshot.update({ where: { invoiceId: id }, data: { totalDifference: 0 } }),
      () => runtime.matchResultSnapshot.delete({ where: { invoiceId: id } }),
      () => runtime.invoiceRecord.delete({ where: { id } }),
    ];
    for (const write of writes) {
      await expect(runAsTenant(tenantId, async () => await write())).rejects.toThrow(/Onaylanmış veya reddedilmiş/);
    }
    expect(await stored(id)).toEqual(before);
  });

  it('cannot be sidestepped by matching with tolerances of the caller’s own', async () => {
    const id = await invoice(200);
    const rematch = await call(matching.POST, {
      user: recorder,
      id,
      body: { unitPriceTolerance: 1000, totalAmountTolerance: 100000, vatAmountTolerance: 100000, quantityTolerance: 100 },
    });
    expect(rematch.status).toBe(200);
    expect((await stored(id)).status).toBe('PRICE_MISMATCH');
  });
});

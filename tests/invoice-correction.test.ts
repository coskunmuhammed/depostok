// Intent (the approved invoice mismatch plan, part 3): a wrongly entered invoice that is unmatched or carries a
// difference can be corrected, which matches it again, or cancelled with a reason, which frees its number; a
// matched, approved, rejected or cancelled invoice can be neither; a new invoice can take the place of a
// rejected or cancelled one on the same goods receipt.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { call, invoiceStore, type User } from './support/invoice-store';
import { prisma as runtime, runAsTenant } from '@/lib/prisma';
import * as invoices from '@/app/api/v1/invoices/route';
import * as correcting from '@/app/api/v1/invoices/[id]/route';
import * as cancelling from '@/app/api/v1/invoices/[id]/cancel/route';
import * as matching from '@/app/api/v1/invoices/[id]/match/route';
import * as approving from '@/app/api/v1/invoices/[id]/approve/route';
import * as rejecting from '@/app/api/v1/invoices/[id]/reject/route';
import { getDashboardSummary } from '@/lib/services/dashboard-service';

let store: Awaited<ReturnType<typeof invoiceStore>>;
let admin: User;
let manager: User;
let approver: User;
let serial = 0;

beforeAll(async () => {
  store = await invoiceStore('CORR');
  ({ admin, manager, approver } = store);
});

afterAll(async () => {
  await store.remove();
});

const nextNumber = () => `FTR-${store.run}-${++serial}`;

/** Records an invoice for an order of 10 shirts at 180 with 100 off the line, billed without that discount. */
async function invoice({
  number = nextNumber(),
  discountAmount = 0,
  match = true,
  goodsReceiptId = undefined as string | undefined,
  replacesInvoiceId = undefined as string | undefined,
} = {}) {
  const order = await store.order(100);
  const created = await call(invoices.POST, {
    user: admin,
    body: {
      supplierInvoiceNumber: number,
      supplierId: store.supplierId,
      purchaseOrderId: order.id,
      goodsReceiptId,
      replacesInvoiceId,
      invoiceDate: '2026-12-14',
      items: [{ purchaseOrderItemId: order.items[0].id, variantId: store.variantId, invoicedQuantity: 10, unitPrice: 180, discountAmount }],
    },
  });
  if (created.status !== 201) return { refused: [created.status, created.body.error], id: '', number };
  const id: string = created.body.data.id;
  if (match) expect((await call(matching.POST, { user: admin, id, body: {} })).status).toBe(200);
  return { id, number, refused: undefined };
}

const stored = (id: string) =>
  store.owner.invoiceRecord.findUniqueOrThrow({
    where: { id },
    include: { items: { orderBy: { id: 'asc' } }, snapshot: true },
  });

/** The body that sends an invoice back as recorded, with `line` and `header` changed. */
async function correction(id: string, line: Record<string, number> = {}, header: Record<string, string> = {}) {
  const record = await stored(id);
  return {
    supplierInvoiceNumber: record.supplierInvoiceNumber,
    invoiceDate: record.invoiceDate.toISOString().slice(0, 10),
    items: record.items.map((item) => ({
      id: item.id,
      invoicedQuantity: item.invoicedQuantity,
      unitPrice: Number(item.unitPrice),
      discountAmount: Number(item.discountAmount),
      vatRate: Number(item.vatRate),
      ...line,
    })),
    ...header,
  };
}

const put = async (id: string, body: unknown, user: User | undefined = admin) =>
  call(correcting.PUT, { user, id, body, method: 'PUT' });
const cancel = (id: string, reason = 'Yanlış girildi.', user: User | undefined = admin) =>
  call(cancelling.POST, { user, id, body: { reason } });

/** A completed delivery an invoice can bill. */
async function goodsReceipt() {
  const receipt = await store.owner.goodsReceipt.create({
    data: {
      tenantId: store.tenantId,
      receiptNumber: `GRN-${nextNumber()}`,
      supplierId: store.supplierId,
      warehouseId: store.warehouseId,
      deliveryNoteNumber: `IRS-${nextNumber()}`,
      receivedById: admin.id,
      status: 'COMPLETED',
    },
  });
  return receipt.id;
}

describe('correcting an invoice', () => {
  it('recomputes the totals, matches again and keeps both sets of values in the audit log', async () => {
    const { id } = await invoice();
    expect((await stored(id)).status).toBe('PRICE_MISMATCH');

    const corrected = await put(id, await correction(id, { discountAmount: 100 }, { invoiceDate: '2026-12-12' }));
    expect(corrected.status).toBe(200);

    const after = await stored(id);
    // (10 x 180 - 100) plus 20% VAT.
    expect([after.status, Number(after.subtotal), Number(after.vatAmount), Number(after.totalAmount)]).toEqual([
      'MATCHED', 1700, 340, 2040,
    ]);
    expect([after.snapshot!.status, Number(after.snapshot!.totalDifference)]).toEqual(['MATCHED', 0]);
    expect(after.invoiceDate.toISOString()).toBe('2026-12-12T00:00:00.000Z');

    const audit = await store.owner.auditLog.findFirstOrThrow({ where: { entityId: id, action: 'INVOICE_UPDATE' } });
    expect(audit).toMatchObject({
      userId: admin.id,
      details: {
        before: { status: 'PRICE_MISMATCH', invoiceDate: '2026-12-14', totalAmount: 2160, items: [{ discountAmount: 0 }] },
        after: { status: 'MATCHED', invoiceDate: '2026-12-12', totalAmount: 2040, items: [{ discountAmount: 100 }] },
      },
    });
  });

  it('leaves a difference standing when the corrected values still differ', async () => {
    const { id } = await invoice();
    expect((await put(id, await correction(id, { unitPrice: 200 }))).status).toBe(200);
    const after = await stored(id);
    expect([after.status, Number(after.totalAmount)]).toEqual(['PRICE_MISMATCH', 2400]);
  });

  it('keeps the stored amounts of a line that was not changed, fractions of a cent included', async () => {
    const created = await call(invoices.POST, {
      user: admin,
      body: {
        supplierInvoiceNumber: nextNumber(),
        supplierId: store.supplierId,
        invoiceDate: '2026-12-14',
        items: [{ variantId: store.variantId, invoicedQuantity: 1000, unitPrice: 0.333 }],
      },
    });
    const id = created.body.data.id;
    expect((await put(id, await correction(id, {}, { supplierInvoiceNumber: nextNumber() }))).status).toBe(200);
    // 1000 x 0.333 plus 20% VAT; the price column keeps 0.33, which would make it 396.
    expect(Number((await stored(id)).totalAmount)).toBe(399.6);
  });

  it('needs every line of the invoice, and a number no other live invoice of the supplier holds', async () => {
    const taken = await invoice();
    const { id } = await invoice();
    const missing = await put(id, { ...(await correction(id)), items: [{ id: 'baska', invoicedQuantity: 1, unitPrice: 1, discountAmount: 0, vatRate: 20 }] });
    expect([missing.status, missing.body.error]).toEqual([400, 'Düzeltme, faturanın kalemlerinin tamamını içermelidir.']);

    const duplicate = await put(id, await correction(id, {}, { supplierInvoiceNumber: taken.number }));
    expect([duplicate.status, duplicate.body.error]).toEqual([
      400,
      `Aynı tedarikçi için '${taken.number}' numaralı fatura kaydı zaten mevcut.`,
    ]);

    expect((await cancel(taken.id)).status).toBe(200);
    expect((await put(id, await correction(id, {}, { supplierInvoiceNumber: taken.number }))).status).toBe(200);
  });

  it('refuses a decision made on the match result from before the correction', async () => {
    const { id } = await invoice();
    const seen = (await stored(id)).snapshot!.matchedAt.toISOString();
    expect((await put(id, await correction(id, { unitPrice: 200 }))).status).toBe(200);

    const stale = await call(approving.POST, { user: manager, id, body: { reason: 'Kabul', matchedAt: seen } });
    expect([stale.status, stale.body.error]).toEqual([
      409,
      'Fatura siz bakarken değişti. Sayfayı yenileyip güncel farkı inceleyin.',
    ]);
    expect((await stored(id)).status).toBe('PRICE_MISMATCH');

    const current = (await stored(id)).snapshot!.matchedAt.toISOString();
    expect((await call(approving.POST, { user: manager, id, body: { reason: 'Kabul', matchedAt: current } })).status).toBe(200);
  });
});

describe('cancelling an invoice', () => {
  it('records who and why, leaves the error count, and frees the number for the same supplier', async () => {
    const { id, number } = await invoice();
    const errors = async () =>
      (await runAsTenant(store.tenantId, () => getDashboardSummary({ tenantId: store.tenantId }))).invoiceMatchErrors;
    const open = await errors();
    expect((await invoice({ number })).refused).toEqual([400, `Aynı tedarikçi için '${number}' numaralı fatura kaydı zaten mevcut.`]);

    const blank = await cancel(id, '  \n ');
    expect([blank.status, blank.body.error]).toEqual([400, 'Gerekçe zorunludur.']);
    expect((await cancel(id, '  Yanlış mal kabul seçildi.  ')).status).toBe(200);

    expect(await stored(id)).toMatchObject({ status: 'CANCELLED', decidedById: admin.id, decisionReason: 'Yanlış mal kabul seçildi.' });
    expect(await store.owner.auditLog.findFirstOrThrow({ where: { entityId: id, action: 'INVOICE_CANCEL' } })).toMatchObject({
      userId: admin.id,
      details: { previousStatus: 'PRICE_MISMATCH', status: 'CANCELLED', reason: 'Yanlış mal kabul seçildi.' },
    });
    expect(await errors()).toBe(open - 1);

    const again = await invoice({ number, match: false });
    expect(again.refused).toBeUndefined();
    expect((await stored(again.id)).supplierInvoiceNumber).toBe(number);

    // The database holds the same rule for two live invoices, whoever writes them.
    const other = await invoice({ match: false });
    await expect(
      runAsTenant(store.tenantId, async () =>
        await runtime.invoiceRecord.update({ where: { id: other.id }, data: { supplierInvoiceNumber: number } })
      )
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('leaves a cancelled invoice that the database will not change', async () => {
    const { id } = await invoice();
    expect((await cancel(id)).status).toBe(200);
    const before = await stored(id);
    const writes = [
      () => runtime.invoiceRecord.update({ where: { id }, data: { status: 'PRICE_MISMATCH' } }),
      () => runtime.matchResultSnapshot.update({ where: { invoiceId: id }, data: { totalDifference: 0 } }),
      () => runtime.invoiceRecord.delete({ where: { id } }),
    ];
    for (const write of writes) {
      await expect(runAsTenant(store.tenantId, async () => await write())).rejects.toThrow(/İptal edilmiş fatura/);
    }
    expect(await stored(id)).toEqual(before);
  });
});

describe('who may correct or cancel, and which invoices', () => {
  it('is refused to a user without INVOICE_MATCH_MANAGE', async () => {
    const { id } = await invoice();
    const before = await stored(id);
    const body = await correction(id, { discountAmount: 100 });
    expect((await put(id, body, approver)).status).toBe(403);
    expect((await cancel(id, 'Yanlış', approver)).status).toBe(403);
    expect((await call(correcting.PUT, { id, body, method: 'PUT' })).status).toBe(401);
    expect((await call(cancelling.POST, { id, body: { reason: 'Yanlış' } })).status).toBe(401);
    expect(await stored(id)).toEqual(before);
  });

  it.each([
    ['matched', 'Eşleşti', (_id: string) => null],
    ['approved', 'Onaylandı', (id: string) => call(approving.POST, { user: manager, id, body: { reason: 'Kabul' } })],
    ['rejected', 'Reddedildi', (id: string) => call(rejecting.POST, { user: manager, id, body: { reason: 'Ret' } })],
    ['cancelled', 'İptal Edildi', (id: string) => cancel(id)],
  ])('is refused on a %s invoice, which stays as it was', async (kind, label, settle) => {
    const { id } = await invoice({ discountAmount: kind === 'matched' ? 100 : 0 });
    await settle(id);
    const before = await stored(id);

    const corrected = await put(id, await correction(id, { unitPrice: 200 }));
    expect([corrected.status, corrected.body.error]).toEqual([
      409,
      `Yalnızca eşleşmemiş veya fark çıkmış fatura düzeltilebilir. (Mevcut: ${label})`,
    ]);
    const cancelled = await cancel(id);
    expect([cancelled.status, cancelled.body.error]).toEqual([
      409,
      `Yalnızca eşleşmemiş veya fark çıkmış fatura iptal edilebilir. (Mevcut: ${label})`,
    ]);
    expect(await stored(id)).toEqual(before);
  });
});

describe('recording an invoice in place of another', () => {
  it('links a rejected or cancelled invoice of the same goods receipt, one live replacement at a time', async () => {
    const receipt = await goodsReceipt();
    const first = await invoice({ goodsReceiptId: receipt });

    expect((await invoice({ goodsReceiptId: receipt, replacesInvoiceId: first.id })).refused).toEqual([
      409,
      'Yalnızca reddedilmiş veya iptal edilmiş faturanın yerine yeni fatura girilebilir.',
    ]);
    expect((await call(rejecting.POST, { user: manager, id: first.id, body: { reason: 'Yeniden kesilecek' } })).status).toBe(200);

    expect((await invoice({ goodsReceiptId: await goodsReceipt(), replacesInvoiceId: first.id })).refused).toEqual([
      400,
      'Yerine geçilecek fatura bu mal kabule ait değil.',
    ]);

    const second = await invoice({ goodsReceiptId: receipt, replacesInvoiceId: first.id });
    expect((await stored(second.id)).replacesInvoiceId).toBe(first.id);
    expect((await invoice({ goodsReceiptId: receipt, replacesInvoiceId: first.id })).refused).toEqual([
      409,
      'Bu faturanın yerine geçen bir fatura zaten var.',
    ]);

    expect((await cancel(second.id)).status).toBe(200);
    const third = await invoice({ goodsReceiptId: receipt, replacesInvoiceId: first.id });
    expect((await stored(third.id)).replacesInvoiceId).toBe(first.id);
  });
});

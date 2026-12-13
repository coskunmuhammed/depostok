// Intent of every test here: the fiscal device task's ask. A till sale is finished by the device's
// receipt, the receipt number is written to the sale, a broken connection leaves the sale safely waiting
// or takes it back, a second receipt is never printed, returns reach the device and the day matches the
// device's Z report. A customer who wants an invoice gets an e-Arşiv through the integrator, issued before
// anything is collected on the register.
import './support/owner-connection';
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { BarcodeType, PaymentType, SaleStatus } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import type { AuthContext } from '../src/lib/auth-context';
import { createRegister, openRegisterSession, closeRegisterSession } from '../src/lib/services/register-service';
import { completeSale } from '../src/lib/services/pos-service';
import { processSalesReturn } from '../src/lib/services/sales-return-service';
import {
  cancelWaitingSale,
  checkConnection,
  closeFiscalDay,
  confirmReceiptNumber,
  declareNotPrinted,
  invoicePdf,
  saveDevice,
  sendCardRefund,
  sendSaleToDevice,
} from '../src/lib/services/fiscal-service';
import { expenseVoucherHtml } from '../src/lib/fiscal/expense-voucher';
import { ReceiptPrintEngine } from '../src/lib/receipt/receipt-engine';
import { FakeHugin } from './support/fake-hugin';
import { FakeNilvera } from './support/fake-nilvera';

const { CASH, CREDIT_CARD, BANK_TRANSFER } = PaymentType;
const PRICE = 499.9;

describe('Till sales on a fiscal device', () => {
  const device = new FakeHugin();
  const integrator = new FakeNilvera();
  let auth: AuthContext;
  let cashier: AuthContext;
  let tenantId: string;
  let registerId: string;
  let sessionId: string;
  let deviceId: string;
  let variantId: string;
  let locationId: string;

  beforeAll(async () => {
    await device.start();
    await integrator.start();
    Object.assign(process.env, {
      HUGIN_GATEWAY_URL: device.url,
      HUGIN_SOFTWARE_ID: '1234567890',
      HUGIN_HARDWARE_ID: 'test-server',
      HUGIN_TSM_TOKEN: 'test-tsm-token',
      HUGIN_TIMEOUT_MS: '5000',
      NILVERA_API_URL: integrator.url,
      NILVERA_API_KEY: 'test-nilvera-key',
      NILVERA_SERIES: 'DPS',
    });

    const stamp = Date.now();
    tenantId = (await prisma.tenant.create({ data: { name: 'Fiscal Tenant', code: `FIS-${stamp}` } })).id;
    const user = await prisma.user.create({
      data: { tenantId, name: 'Kasa Admin', email: `fiscal-${stamp}@test.com`, passwordHash: 'hashed' },
    });
    auth = { userId: user.id, tenantId, name: user.name, email: user.email, roles: ['ADMIN'], permissions: ['RETAIL_POS_ACCESS', 'RETAIL_SALE_CREATE', 'RETAIL_DISCOUNT_CART'] };
    cashier = { ...auth, roles: ['CASHIER'], permissions: ['RETAIL_POS_ACCESS', 'RETAIL_SALE_CREATE'] };

    const company = await prisma.company.create({ data: { tenantId, name: 'Deneme Giyim', taxNumber: '1111111111', taxOffice: 'Didim' } });
    const branch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Mağaza', code: `BR-${stamp}` } });
    const warehouse = await prisma.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Mağaza', code: `WH-${stamp}`, type: 'STORE' } });
    const location = await prisma.location.create({
      data: { tenantId, warehouseId: warehouse.id, zone: 'M', aisle: '01', rack: 'A', shelf: '01', code: `M-${stamp}`, barcode: `LOC-${stamp}`, isSellable: true },
    });
    locationId = location.id;
    await prisma.location.create({
      data: { tenantId, warehouseId: warehouse.id, zone: 'Q', aisle: '01', rack: 'Q', shelf: '01', code: `Q-${stamp}`, barcode: `LOCQ-${stamp}`, isSellable: false, isQuarantine: true, locationPurpose: 'QUARANTINE' },
    });
    registerId = (await createRegister(auth, { branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: location.id, code: `K-${stamp}`, name: 'Kasa 1' })).id;
    sessionId = (await openRegisterSession(auth, registerId, 500)).id;

    const product = await prisma.product.create({
      data: { tenantId, name: 'Siyah Tişört', mainSku: `SKU-${stamp}`, purchasePrice: 150, salePrice: PRICE, vatRate: 20 },
    });
    const variant = await prisma.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `VAR-${stamp}`, size: 'M', color: 'Siyah', salePrice: PRICE, costPrice: 150 },
    });
    variantId = variant.id;
    await prisma.barcode.create({ data: { tenantId, variantId, code: `869${stamp}`.slice(0, 13), type: BarcodeType.EAN13, isPrimary: true } });
    await prisma.stockBalance.create({ data: { tenantId, locationId, variantId, quantity: 100, reservedQty: 0 } });

    deviceId = (await saveDevice(auth, { registerId, serialNo: 'FU00001234', isActive: true })).id;
  });

  beforeEach(() => {
    device.faults.clear();
    integrator.fault = null;
    integrator.unnumbered = false;
  });

  afterAll(async () => {
    await device.stop();
    await integrator.stop();
    const tables = ['StockMovement', 'StockMovementItem', 'AuditLog', 'Sale', 'SaleItem', 'SalesReturn', 'SalesReturnItem', 'FiscalDocument'];
    for (const table of tables) await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER ALL;`);
    try {
      // Lines that point at the variant without a cascade go first.
      await prisma.salesReturnItem.deleteMany({ where: { tenantId } });
      await prisma.stockMovementItem.deleteMany({ where: { tenantId } });
      await prisma.saleItem.deleteMany({ where: { tenantId } });
      await prisma.tenant.delete({ where: { id: tenantId } });
    } finally {
      for (const table of tables) await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER ALL;`);
    }
  });

  let keys = 0;
  const buyer = { taxNumber: '10000000146', name: 'Ayşe Yılmaz', address: 'Atatürk Bulvarı 1', district: 'Didim', city: 'Aydın' };
  const sell = (
    payments: Array<{ paymentType: PaymentType; amount: number }>,
    extra: { quantity?: number; cartDiscount?: number; invoice?: typeof buyer; as?: AuthContext } = {}
  ) =>
    completeSale(extra.as ?? auth, {
      registerId,
      registerSessionId: sessionId,
      items: [{ variantId, quantity: extra.quantity ?? 1, unitPrice: PRICE }],
      payments,
      cartDiscount: extra.cartDiscount,
      invoice: extra.invoice,
      idempotencyKey: `fiscal-${Date.now()}-${++keys}`,
    });
  const card = (amount = PRICE) => [{ paymentType: CREDIT_CARD, amount }];
  const stock = async () => (await prisma.stockBalance.findFirstOrThrow({ where: { variantId, locationId } })).quantity;
  const saleRow = (id: string) => prisma.sale.findUniqueOrThrow({ where: { id }, include: { fiscalDocument: true, items: true } });
  const printedSince = (before: number) => device.receipts.length - before;

  it('keeps the sale waiting until the device prints, then writes the receipt number to it', async () => {
    const sale = (await sell([{ paymentType: CASH, amount: 500 }, { paymentType: CREDIT_CARD, amount: 449.8 }], { quantity: 2, cartDiscount: 50 }))!;
    expect(sale.status).toBe(SaleStatus.AWAITING_FISCAL);

    const state = await sendSaleToDevice(auth, sale.id);

    expect(state).toMatchObject({ saleStatus: 'COMPLETED', jobStatus: 'DONE', receiptNo: '0023_0001' });
    const receipt = device.receipts.at(-1)!;
    // What reached the register: the line at list price, the cart discount apart, both tenders.
    expect(receipt.body.items).toEqual([{ name: 'Siyah Tişört M Siyah', quantity: '2', unitPrice: '499.90', amount: '999.80', vatRate: 20 }]);
    expect(receipt.body.totals).toEqual({ documentTotal: '999.80', discounts: [{ amount: '50.00' }], netTotal: '949.80' });
    expect([receipt.cash, receipt.card]).toEqual([500, 449.8]);
    const row = await saleRow(sale.id);
    expect(row.fiscalDocument).toMatchObject({ receiptNo: '0023_0001', zNo: 23 });
    expect(Number(row.fiscalDocument!.vatTotal)).toBe(158.3);
    expect(await prisma.notification.count({ where: { tenantId, type: 'FISCAL_MISMATCH' } })).toBe(0);
    await expect(new ReceiptPrintEngine().printSaleReceipt(auth, sale.id)).rejects.toThrow('yazar kasadan kesilir');
  });

  it('refuses what one receipt cannot carry, and a new sale or a session close while one waits', async () => {
    await expect(sell([{ paymentType: BANK_TRANSFER, amount: PRICE }])).rejects.toThrow('faturalı satışta');

    const before = await stock();
    const waiting = (await sell(card()))!;
    await expect(sell(card())).rejects.toThrow(waiting.saleNumber);
    await expect(closeRegisterSession(auth, sessionId, 500, 'x')).rejects.toThrow('fiş bekleyen satış');
    await expect(closeFiscalDay(auth, deviceId)).rejects.toThrow('Fiş bekleyen satış');
    expect(await stock()).toBe(before - 1);
    await cancelWaitingSale(auth, waiting.id);
    expect(await stock()).toBe(before);
  });

  it('holds a declined card sale with no receipt until the cashier takes it back', async () => {
    const before = await stock();
    const printed = device.receipts.length;
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'decline');

    const state = await sendSaleToDevice(auth, sale.id);
    expect(state).toMatchObject({ saleStatus: 'AWAITING_FISCAL', jobStatus: 'FAILED' });

    const cancelled = await cancelWaitingSale(auth, sale.id);
    expect(cancelled).toMatchObject({ saleStatus: 'CANCELLED', jobStatus: 'CANCELLED' });
    expect(await stock()).toBe(before);
    expect(printedSince(printed)).toBe(0);
    // The register was left idle: the next sale prints.
    const next = (await sell(card()))!;
    expect((await sendSaleToDevice(auth, next.id)).saleStatus).toBe('COMPLETED');
  });

  it('never prints twice when the answer to a printed receipt is lost, and reads its number from the device', async () => {
    const printed = device.receipts.length;
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'print-then-drop');

    expect((await sendSaleToDevice(auth, sale.id)).jobStatus).toBe('UNKNOWN');
    await expect(cancelWaitingSale(auth, sale.id)).rejects.toThrow('kesinleşmeden');

    const done = await sendSaleToDevice(auth, sale.id);
    expect(done).toMatchObject({ saleStatus: 'COMPLETED', receiptNo: device.receipts.at(-1)!.receiptNo });
    expect(printedSince(printed)).toBe(1);
  });

  it('asks for the slip number only when the device cannot give it, and records that it was typed', async () => {
    const printed = device.receipts.length;
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'print-then-drop');
    await sendSaleToDevice(auth, sale.id);
    device.faults.set('GET /v1/reports/X', 'offline');
    expect((await sendSaleToDevice(auth, sale.id)).jobStatus).toBe('NEEDS_NUMBER');

    const slip = device.receipts.at(-1)!.receiptNo;
    device.faults.set('GET /v1/reports/X', 'offline');
    expect(await confirmReceiptNumber(auth, sale.id, slip)).toMatchObject({ saleStatus: 'COMPLETED', receiptNo: slip });
    expect(printedSince(printed)).toBe(1);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, action: 'FISCAL_RECEIPT_ISSUED', entityId: sale.id } });
    expect(JSON.stringify(log)).toContain('"typed":true');
  });

  it('takes over the document a lost start left open instead of locking the till', async () => {
    const sale = (await sell(card()))!;
    const asked = device.calls.length;
    device.faults.set('POST /v1/documents', 'print-then-drop');

    expect((await sendSaleToDevice(auth, sale.id)).saleStatus).toBe('COMPLETED');
    expect(device.calls.slice(asked).filter((c) => c === 'POST /v1/documents').length).toBe(1);
  });

  it('warns when the device prints another total than the sale', async () => {
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'other-total');
    await sendSaleToDevice(auth, sale.id);

    expect(await prisma.notification.count({ where: { tenantId, type: 'FISCAL_MISMATCH', entityId: sale.id } })).toBe(1);
  });

  it('finishes the same open document when the request never arrived', async () => {
    const printed = device.receipts.length;
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'drop');
    expect((await sendSaleToDevice(auth, sale.id)).jobStatus).toBe('UNKNOWN');
    const opened = device.calls.filter((c) => c === 'POST /v1/documents').length;

    expect((await sendSaleToDevice(auth, sale.id)).saleStatus).toBe('COMPLETED');

    expect(device.calls.filter((c) => c === 'POST /v1/documents').length).toBe(opened);
    expect(printedSince(printed)).toBe(1);
  });

  it('keeps a charged card waiting until the receipt comes out', async () => {
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'paid-not-printed');
    expect((await sendSaleToDevice(auth, sale.id)).jobStatus).toBe('PAID');
    // Without these the charged card could not be voided or refunded from the app.
    const job = await prisma.fiscalJob.findFirstOrThrow({ where: { saleId: sale.id } });
    expect(job.cardPayment).toMatchObject({ transactionId: 900, bankReferenceNo: 'REF900' });
    await expect(cancelWaitingSale(auth, sale.id)).rejects.toThrow('kesinleşmeden');

    expect((await sendSaleToDevice(auth, sale.id)).saleStatus).toBe('COMPLETED');
  });

  it('sends one receipt when the same sale is sent twice at once', async () => {
    const printed = device.receipts.length;
    const sale = (await sell(card()))!;
    const asked = device.calls.length;

    // Holding the job's row makes both callers read it as free before either can take it.
    const { both } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "FiscalJob" WHERE "saleId" = ${sale.id} FOR UPDATE`;
      const both = Promise.all([sendSaleToDevice(auth, sale.id), sendSaleToDevice(auth, sale.id)]);
      await expect
        .poll(async () => {
          const [{ waiting }] = await prisma.$queryRaw<Array<{ waiting: number }>>`
            SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`;
          return waiting;
        })
        .toBe(2);
      return { both };
    });
    await both;

    // Not left to the register to refuse the second: it is never asked.
    expect(device.calls.slice(asked)).toEqual(['POST /v1/documents', expect.stringMatching(/^PUT \/v1\/documents\//)]);
    expect(printedSince(printed)).toBe(1);
    expect((await saleRow(sale.id)).status).toBe(SaleStatus.COMPLETED);
  });

  it('warns about an unreachable device and lets the untouched sale be taken back', async () => {
    device.faults.set('GET /v1/status', 'offline');
    expect((await checkConnection(auth, registerId)).problem).toContain('DEVICE_OFFLINE');

    const sale = (await sell(card()))!;
    device.faults.set('POST /v1/documents', 'offline');
    expect((await sendSaleToDevice(auth, sale.id)).jobStatus).toBe('FAILED');
    expect((await cancelWaitingSale(auth, sale.id)).saleStatus).toBe('CANCELLED');
  });

  it('lets only a manager declare that no receipt came out', async () => {
    const sale = (await sell(card()))!;
    device.faults.set('PUT /v1/documents/', 'drop');
    await sendSaleToDevice(auth, sale.id);

    await expect(declareNotPrinted(cashier, sale.id)).rejects.toThrow('yalnız yönetici');
    expect((await declareNotPrinted(auth, sale.id)).jobStatus).toBe('FAILED');
    expect((await cancelWaitingSale(auth, sale.id)).saleStatus).toBe('CANCELLED');
  });

  async function soldAndReturned(quantity: number, returned: number) {
    const sale = (await sell(card(PRICE * quantity), { quantity }))!;
    await sendSaleToDevice(auth, sale.id);
    const row = await saleRow(sale.id);
    const salesReturn = (await processSalesReturn(auth, {
      saleId: sale.id,
      reason: 'Beden uymadı',
      items: [{ saleItemId: row.items[0].id, variantId, quantity: returned, isDamaged: false }],
    }))!;
    return { row, salesReturn };
  }

  it('voids the card payment for a full same day return and refunds a partial one', async () => {
    const full = await soldAndReturned(1, 1);
    const transactionId = (full.row.fiscalDocument!.cardPayment as { transactionId: number }).transactionId;
    expect((await sendCardRefund(auth, full.salesReturn.id))?.status).toBe('DONE');
    expect(device.voids.at(-1)).toBe(transactionId);

    const part = await soldAndReturned(2, 1);
    expect((await sendCardRefund(auth, part.salesReturn.id))?.status).toBe('DONE');
    const reference = (part.row.fiscalDocument!.cardPayment as { bankReferenceNo: string }).bankReferenceNo;
    expect(device.refunds.at(-1)).toEqual({ amount: '499.90', bankId: 46, bankReferenceNo: reference });

    // 499,90 with 20% KDV inside: 416,58 + 83,32.
    const voucher = await expenseVoucherHtml(auth, part.salesReturn.id);
    expect(voucher).toContain(part.row.fiscalDocument!.receiptNo);
    expect(voucher).toContain('<td>416.58 ₺</td><td>83.32 ₺</td><td>499.90 ₺</td>');
  });

  it('never resends a card refund whose answer was lost', async () => {
    const { salesReturn } = await soldAndReturned(2, 1);
    const refunds = () => device.calls.filter((c) => c === 'POST /v1/pos/refunds').length;
    const before = refunds();
    device.faults.set('POST /v1/pos/refunds', 'drop');

    expect((await sendCardRefund(auth, salesReturn.id))?.status).toBe('UNKNOWN');
    expect((await sendCardRefund(auth, salesReturn.id))?.status).toBe('UNKNOWN');
    expect(refunds()).toBe(before + 1);
  });

  const invoiceOf = (saleId: string) => prisma.eInvoice.findUniqueOrThrow({ where: { saleId } });

  it('issues the e-Arşiv first and then collects on the register as that invoice', async () => {
    const sale = (await sell(card(949.8), { quantity: 2, cartDiscount: 50, invoice: buyer }))!;

    const state = await sendSaleToDevice(auth, sale.id);

    const invoice = await invoiceOf(sale.id);
    expect(state).toMatchObject({ saleStatus: 'COMPLETED', invoiceNo: invoice.number });
    const sent = integrator.invoices.get(invoice.id)!.model;
    // 949,80 charged at 20% KDV: 791,50 + 158,30.
    expect(sent.InvoiceInfo).toMatchObject({ PayableAmount: 949.8, KdvTotal: 158.3, GeneralKDV20Total: 158.3 });
    expect(sent.InvoiceInfo.LineExtensionAmount - sent.InvoiceInfo.GeneralAllowanceTotal).toBeCloseTo(791.5, 2);
    expect(sent.CustomerInfo).toMatchObject({ TaxNumber: '10000000146', Name: 'Ayşe Yılmaz', City: 'Aydın' });
    expect(device.receipts.at(-1)!.body).toMatchObject({
      saleType: 'E_ARCHIVE',
      customer: { taxName: 'Ayşe Yılmaz', taxId: '10000000146' },
      invoiceId: invoice.number,
    });
    expect((await invoicePdf(auth, sale.id)).pdf.toString()).toContain('%PDF');
  });

  it('collects nothing while the integrator cannot be reached, and issues one invoice once it can', async () => {
    const made = integrator.invoices.size;
    const sale = (await sell(card(), { invoice: buyer }))!;
    const asked = device.calls.length;
    integrator.fault = 'drop';

    expect(await sendSaleToDevice(auth, sale.id)).toMatchObject({ saleStatus: 'AWAITING_FISCAL', jobStatus: 'FAILED', invoiceNo: null });
    expect(device.calls.length).toBe(asked);
    await expect(cancelWaitingSale(auth, sale.id)).rejects.toThrow('Fatura durumu sorulamadığı');

    integrator.fault = null;
    expect((await sendSaleToDevice(auth, sale.id)).saleStatus).toBe('COMPLETED');
    expect(integrator.invoices.size).toBe(made + 1);
  });

  it('finds the invoice whose answer was lost instead of issuing a second one', async () => {
    const made = integrator.invoices.size;
    const sale = (await sell(card(), { invoice: buyer }))!;
    integrator.fault = 'create-then-drop';
    expect((await sendSaleToDevice(auth, sale.id)).saleStatus).toBe('AWAITING_FISCAL');

    integrator.fault = null;
    const state = await sendSaleToDevice(auth, sale.id);

    const invoice = await invoiceOf(sale.id);
    expect(state).toMatchObject({ saleStatus: 'COMPLETED', invoiceNo: integrator.invoices.get(invoice.id)!.number });
    expect(integrator.invoices.size).toBe(made + 1);
  });

  it('collects nothing until the invoice has its number', async () => {
    const sale = (await sell(card(), { invoice: buyer }))!;
    const asked = device.calls.length;
    integrator.unnumbered = true;

    expect(await sendSaleToDevice(auth, sale.id)).toMatchObject({ saleStatus: 'AWAITING_FISCAL', jobStatus: 'FAILED' });
    expect(device.calls.length).toBe(asked);

    integrator.unnumbered = false;
    const state = await sendSaleToDevice(auth, sale.id);
    const invoice = await invoiceOf(sale.id);
    expect(state).toMatchObject({ saleStatus: 'COMPLETED', invoiceNo: integrator.invoices.get(invoice.id)!.number });
    expect(device.receipts.at(-1)!.body.invoiceId).toBe(invoice.number);
  });

  it('reads the number of a lost invoiced collection from the device', async () => {
    const sale = (await sell(card(), { invoice: buyer }))!;
    device.faults.set('PUT /v1/documents/', 'print-then-drop');
    await sendSaleToDevice(auth, sale.id);

    const state = await sendSaleToDevice(auth, sale.id);

    expect(state).toMatchObject({ saleStatus: 'COMPLETED', receiptNo: device.receipts.at(-1)!.receiptNo });
  });

  it('names the invoice, not the information slip, on the gider pusulası of an invoiced sale', async () => {
    const sale = (await sell(card(), { invoice: buyer }))!;
    await sendSaleToDevice(auth, sale.id);
    const row = await saleRow(sale.id);
    const salesReturn = (await processSalesReturn(auth, {
      saleId: sale.id,
      reason: 'Beden uymadı',
      items: [{ saleItemId: row.items[0].id, variantId, quantity: 1, isDamaged: false }],
    }))!;

    const voucher = await expenseVoucherHtml(auth, salesReturn.id);

    expect(voucher).toContain(`e-Arşiv faturası: ${(await invoiceOf(sale.id)).number}`);
    expect(voucher).not.toContain('yazar kasa fişi');
  });

  it('cancels the invoice of a sale whose card was declined and taken back', async () => {
    const sale = (await sell(card(), { invoice: buyer }))!;
    device.faults.set('PUT /v1/documents/', 'decline');
    await sendSaleToDevice(auth, sale.id);

    await cancelWaitingSale(auth, sale.id);

    const invoice = await invoiceOf(sale.id);
    expect(invoice.status).toBe('CANCELLED');
    expect(integrator.invoices.get(invoice.id)!.cancelled).toBe(true);
  });

  it('takes a bank transfer only with an invoice and keeps it off the register', async () => {
    const transfer = [{ paymentType: BANK_TRANSFER, amount: PRICE }];
    const asked = device.calls.length;
    const sale = (await sell(transfer, { invoice: buyer }))!;

    const state = await sendSaleToDevice(auth, sale.id);

    expect(state).toMatchObject({ saleStatus: 'COMPLETED', receiptNo: null, invoiceNo: (await invoiceOf(sale.id)).number });
    expect(device.calls.length).toBe(asked);
    const row = await saleRow(sale.id);
    const salesReturn = (await processSalesReturn(auth, {
      saleId: sale.id,
      reason: 'Beden uymadı',
      items: [{ saleItemId: row.items[0].id, variantId, quantity: 1, isDamaged: false }],
    }))!;
    expect(await expenseVoucherHtml(auth, salesReturn.id)).toContain(`e-Arşiv faturası: ${state.invoiceNo}`);
  });

  it('refuses, before stock moves, an invoice that could not be issued', async () => {
    const before = await stock();
    await expect(sell(card(), { invoice: { ...buyer, taxNumber: '123' } })).rejects.toThrow('VKN');
    await expect(sell(card(), { invoice: { ...buyer, taxNumber: '1234567890' } })).rejects.toThrow('vergi dairesi');
    await expect(sell(card(), { invoice: buyer, as: cashier })).rejects.toThrow('RETAIL_EINVOICE_ISSUE');
    expect(await stock()).toBe(before);
  });

  it('takes a timed out refund as unknown, not as refused', async () => {
    const { salesReturn } = await soldAndReturned(2, 1);
    device.faults.set('POST /v1/pos/refunds', 'late');

    expect((await sendCardRefund(auth, salesReturn.id))?.status).toBe('UNKNOWN');

    const log = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, action: 'FISCAL_JOB_RESULT', entityId: salesReturn.id } });
    expect(JSON.stringify(log)).toContain('"status":"UNKNOWN"');
  });

  it('returns what was paid for goods sold with a cart discount', async () => {
    const sale = (await sell(card(900), { quantity: 2, cartDiscount: 99.8 }))!;
    await sendSaleToDevice(auth, sale.id);
    const row = await saleRow(sale.id);

    const salesReturn = (await processSalesReturn(auth, {
      saleId: sale.id,
      reason: 'Beden uymadı',
      items: [{ saleItemId: row.items[0].id, variantId, quantity: 1, isDamaged: false }],
    }))!;

    // 900,00 was paid for two.
    expect(Number(salesReturn.refundAmount)).toBe(450);
    expect((await sendCardRefund(auth, salesReturn.id))?.amount).toBe(450);
    expect(await expenseVoucherHtml(auth, salesReturn.id)).toContain('<td>375.00 ₺</td><td>75.00 ₺</td><td>450.00 ₺</td>');
  });

  it('gives back exactly what was paid when a cart discount does not divide by the pieces', async () => {
    // 3 x 499,90 less 0,01: 1499,69 was paid.
    const sale = (await sell(card(1499.69), { quantity: 3, cartDiscount: 0.01 }))!;
    await sendSaleToDevice(auth, sale.id);
    const row = await saleRow(sale.id);
    const back = (quantity: number) =>
      processSalesReturn(auth, {
        saleId: sale.id,
        reason: 'Beden uymadı',
        items: [{ saleItemId: row.items[0].id, variantId, quantity, isDamaged: false }],
      });

    const first = (await back(2))!;
    const rest = (await back(1))!;

    expect(Number(first.refundAmount) * 100 + Number(rest.refundAmount) * 100).toBeCloseTo(149969, 6);
    const voucher = await expenseVoucherHtml(auth, first.id);
    expect(voucher).toContain(`${Number(first.refundAmount).toFixed(2)} ₺</th></tr></table>`);
  });

  // Prisma does not know this index, so a generated migration can drop it unnoticed.
  it('has the database index that allows one waiting sale per register', async () => {
    const found = await prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM pg_indexes WHERE indexname = 'Sale_one_awaiting_fiscal_per_register'`;
    expect(found).toHaveLength(1);
  });

  it('matches the day against the device Z report and flags a receipt the app does not have', async () => {
    // The report counts an invoiced collection apart from the receipts.
    await sendSaleToDevice(auth, (await sell(card(), { invoice: buyer }))!.id);

    const matched = await closeFiscalDay(auth, deviceId);
    expect(matched).toMatchObject({ zNo: 23, matched: true, differences: [] });

    const sale = (await sell(card()))!;
    await sendSaleToDevice(auth, sale.id);
    device.ringUpOnDevice(100);
    const off = await closeFiscalDay(auth, deviceId);

    expect(off.matched).toBe(false);
    expect(off.differences).toEqual([
      { field: 'Fiş sayısı', device: 2, own: 1 },
      { field: 'Satış toplamı', device: 599.9, own: 499.9 },
      { field: 'Nakit', device: 100, own: 0 },
    ]);
    expect(await prisma.notification.count({ where: { tenantId, type: 'FISCAL_Z_MISMATCH' } })).toBe(1);
    await expect(closeFiscalDay(auth, deviceId, { zNo: 24, total: 1, cash: 1, card: 0 })).rejects.toThrow('zaten kayıtlı');
  });
});

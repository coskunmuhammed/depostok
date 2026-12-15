// Intent of every test here: the captain's ask that a sale can be saved without the fiscal device ("Post
// olmadan veya fatura kesmeden de satış çıkabilmeli. Stoktan düşebilmeli.") on a register that has one,
// chosen as a box in the payment window for whoever holds RETAIL_SALE_WITHOUT_DEVICE (13 ve 15 Aralık 2026 kararları).
import './support/owner-connection';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { BarcodeType, PaymentType, SaleStatus } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import type { AuthContext } from '../src/lib/auth-context';
import { createRegister, openRegisterSession } from '../src/lib/services/register-service';
import { completeSale, getPosDashboardStats, getSalesHistory } from '../src/lib/services/pos-service';
import { processSalesReturn } from '../src/lib/services/sales-return-service';
import { calculateExpectedSessionCash } from '../src/lib/services/cash-movement-service';
import { getEndOfDaySummaryReport } from '../src/lib/services/retail-report-service';
import { cancelWaitingSale, closeFiscalDay, saveDevice, sendSaleToDevice } from '../src/lib/services/fiscal-service';
import { DEFAULT_ROLE_PERMISSIONS } from '../src/lib/permissions';
import { PERMISSION_LABELS } from '../src/lib/permission-labels';
import { FakeHugin } from './support/fake-hugin';

const { CASH, CREDIT_CARD, BANK_TRANSFER } = PaymentType;
const PRICE = 499.9;

describe('Sale saved without the fiscal device', () => {
  const device = new FakeHugin();
  let admin: AuthContext;
  let seller: AuthContext;
  let cashier: AuthContext;
  let tenantId: string;
  let registerId: string;
  let sessionId: string;
  let plainRegisterId: string;
  let plainSessionId: string;
  let deviceId: string;
  let variantId: string;
  let locationId: string;

  beforeAll(async () => {
    await device.start();
    Object.assign(process.env, {
      HUGIN_GATEWAY_URL: device.url,
      HUGIN_SOFTWARE_ID: '1234567890',
      HUGIN_HARDWARE_ID: 'test-server',
      HUGIN_TSM_TOKEN: 'test-tsm-token',
      HUGIN_TIMEOUT_MS: '5000',
    });

    const stamp = Date.now();
    tenantId = (await prisma.tenant.create({ data: { name: 'Cihazsız Tenant', code: `NOD-${stamp}` } })).id;
    const user = await prisma.user.create({
      data: { tenantId, name: 'Kasa Admin', email: `nodevice-${stamp}@test.com`, passwordHash: 'hashed' },
    });
    const base = { userId: user.id, tenantId, name: user.name, email: user.email };
    admin = { ...base, roles: ['ADMIN'], permissions: [] };
    cashier = { ...base, roles: ['CASHIER'], permissions: ['RETAIL_POS_ACCESS', 'RETAIL_SALE_CREATE', 'RETAIL_SALE_RETURN'] };
    seller = { ...cashier, permissions: [...cashier.permissions, 'RETAIL_SALE_WITHOUT_DEVICE'] };

    const company = await prisma.company.create({ data: { tenantId, name: 'Deneme Giyim', taxNumber: '1111111111', taxOffice: 'Didim' } });
    const branch = await prisma.branch.create({ data: { tenantId, companyId: company.id, name: 'Mağaza', code: `BR-${stamp}` } });
    const warehouse = await prisma.warehouse.create({ data: { tenantId, branchId: branch.id, name: 'Mağaza', code: `WH-${stamp}`, type: 'STORE' } });
    const location = await prisma.location.create({
      data: { tenantId, warehouseId: warehouse.id, zone: 'M', aisle: '01', rack: 'A', shelf: '01', code: `M-${stamp}`, barcode: `LOC-${stamp}`, isSellable: true },
    });
    locationId = location.id;
    const makeRegister = (code: string) =>
      createRegister(admin, { branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: location.id, code, name: code });
    registerId = (await makeRegister(`K-${stamp}`)).id;
    plainRegisterId = (await makeRegister(`P-${stamp}`)).id;
    sessionId = (await openRegisterSession(admin, registerId, 500)).id;
    plainSessionId = (await openRegisterSession(admin, plainRegisterId, 0)).id;

    const product = await prisma.product.create({
      data: { tenantId, name: 'Siyah Tişört', mainSku: `SKU-${stamp}`, purchasePrice: 150, salePrice: PRICE, vatRate: 20 },
    });
    variantId = (
      await prisma.productVariant.create({
        data: { tenantId, productId: product.id, variantSku: `VAR-${stamp}`, size: 'M', color: 'Siyah', salePrice: PRICE, costPrice: 150 },
      })
    ).id;
    await prisma.barcode.create({ data: { tenantId, variantId, code: `869${stamp}`.slice(0, 13), type: BarcodeType.EAN13, isPrimary: true } });
    await prisma.stockBalance.create({ data: { tenantId, locationId, variantId, quantity: 100, reservedQty: 0 } });

    deviceId = (await saveDevice(admin, { registerId, serialNo: 'FU00009999', isActive: true })).id;
  });

  afterAll(async () => {
    await device.stop();
    const tables = ['StockMovement', 'StockMovementItem', 'AuditLog', 'Sale', 'SaleItem', 'SalesReturn', 'SalesReturnItem', 'FiscalDocument'];
    for (const table of tables) await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER ALL;`);
    try {
      await prisma.salesReturnItem.deleteMany({ where: { tenantId } });
      await prisma.stockMovementItem.deleteMany({ where: { tenantId } });
      await prisma.saleItem.deleteMany({ where: { tenantId } });
      await prisma.tenant.delete({ where: { id: tenantId } });
    } finally {
      for (const table of tables) await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER ALL;`);
    }
  });

  let keys = 0;
  const sell = (
    payments: Array<{ paymentType: PaymentType; amount: number }>,
    extra: { as?: AuthContext; withoutDevice?: unknown; externalDocumentNo?: string; invoice?: object; quantity?: number; plain?: boolean; key?: string } = {}
  ) =>
    completeSale(extra.as ?? seller, {
      registerId: extra.plain ? plainRegisterId : registerId,
      registerSessionId: extra.plain ? plainSessionId : sessionId,
      items: [{ variantId, quantity: extra.quantity ?? 1, unitPrice: PRICE }],
      payments,
      withoutDevice: extra.withoutDevice as boolean | undefined,
      externalDocumentNo: extra.externalDocumentNo,
      invoice: extra.invoice as never,
      idempotencyKey: extra.key ?? `nodev-${Date.now()}-${++keys}`,
    });
  const skip = (payments: Array<{ paymentType: PaymentType; amount: number }> = [{ paymentType: CASH, amount: PRICE }], extra: Parameters<typeof sell>[1] = {}) =>
    sell(payments, { ...extra, withoutDevice: true });
  const stock = async () => (await prisma.stockBalance.findFirstOrThrow({ where: { variantId, locationId } })).quantity;
  const written = async () => ({
    sales: await prisma.sale.count({ where: { tenantId } }),
    movements: await prisma.stockMovement.count({ where: { tenantId } }),
    jobs: await prisma.fiscalJob.count({ where: { tenantId } }),
    stock: await stock(),
    audits: await prisma.auditLog.count({ where: { tenantId } }),
  });

  it('completes at once, takes the stock out in the same transaction and opens no job for the device', async () => {
    const before = await written();
    const sale = (await skip([{ paymentType: CASH, amount: PRICE * 2 }], { quantity: 2, externalDocumentNo: '  FIS-123 ' }))!;

    expect(sale.status).toBe(SaleStatus.COMPLETED);
    expect(sale).toMatchObject({ withoutDevice: true, externalDocumentNo: 'FIS-123' });
    expect(await stock()).toBe(before.stock - 2);
    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { saleId: sale.id }, include: { items: true } });
    expect(movement.type).toBe('SATIS');
    expect(movement.items[0].quantity).toBe(2);
    expect(await prisma.fiscalJob.count({ where: { saleId: sale.id } })).toBe(0);
    expect((await written()).jobs).toBe(before.jobs);
    expect(device.calls.filter((c) => c.includes('documents'))).toEqual([]);
  });

  it('leaves a sale with the box empty waiting for the device, as before', async () => {
    const sale = (await sell([{ paymentType: CREDIT_CARD, amount: PRICE }]))!;
    expect(sale.status).toBe(SaleStatus.AWAITING_FISCAL);
    expect(sale.withoutDevice).toBe(false);
    expect(await prisma.fiscalJob.count({ where: { saleId: sale.id, kind: 'SALE' } })).toBe(1);
    await sendSaleToDevice(admin, sale.id);
  });

  it('refuses a user without the permission with 403 and writes nothing', async () => {
    const before = await written();
    await expect(skip([{ paymentType: CASH, amount: PRICE }], { as: cashier })).rejects.toMatchObject({ statusCode: 403 });
    expect(await written()).toEqual(before);
  });

  it('lets an ADMIN skip the device without listing the permission', async () => {
    expect((await skip([{ paymentType: CASH, amount: PRICE }], { as: admin }))!.status).toBe(SaleStatus.COMPLETED);
  });

  it('refuses it together with an e-Arşiv invoice, before stock moves', async () => {
    const before = await written();
    const buyer = { taxNumber: '10000000146', name: 'Ayşe Yılmaz', address: 'Atatürk Bulvarı 1', district: 'Didim', city: 'Aydın' };
    await expect(skip([{ paymentType: BANK_TRANSFER, amount: PRICE }], { invoice: buyer })).rejects.toThrow('e-Arşiv');
    expect(await written()).toEqual(before);
  });

  it('refuses a document number without the box, a box that is not true or false, and a register without a device', async () => {
    const before = await written();
    await expect(sell([{ paymentType: CASH, amount: PRICE }], { externalDocumentNo: 'A-1' })).rejects.toThrow('Belge no');
    await expect(sell([{ paymentType: CASH, amount: PRICE }], { withoutDevice: 'true' })).rejects.toThrow('anlaşılmadı');
    await expect(skip([{ paymentType: CASH, amount: PRICE }], { plain: true })).rejects.toThrow('yazar kasa yok');
    await expect(skip([{ paymentType: CASH, amount: PRICE }], { externalDocumentNo: 'x'.repeat(65) })).rejects.toThrow('64');
    expect(await written()).toEqual(before);
  });

  it('keeps a register without a device exactly as it was', async () => {
    const sale = (await sell([{ paymentType: CASH, amount: PRICE }], { plain: true }))!;
    expect(sale).toMatchObject({ status: SaleStatus.COMPLETED, withoutDevice: false, externalDocumentNo: null });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: sale.id } });
    expect(log.action).toBe('RETAIL_SALE_COMPLETE');
  });

  it('writes an audit entry with who, which register, the amount and the document number', async () => {
    const sale = (await skip([{ paymentType: CASH, amount: PRICE }], { externalDocumentNo: 'FAT-77' }))!;
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: sale.id } });
    expect(log).toMatchObject({ action: 'RETAIL_SALE_COMPLETE_WITHOUT_DEVICE', userId: seller.userId, entity: 'Sale' });
    expect(log.details).toMatchObject({ grandTotal: PRICE, externalDocumentNo: 'FAT-77', registerCode: expect.stringMatching(/^K-/) });
  });

  it('answers a repeated request with the same sale and refuses the same key with the box changed', async () => {
    const key = `nodev-retry-${Date.now()}`;
    const first = (await skip([{ paymentType: CASH, amount: PRICE }], { key }))!;
    const again = (await skip([{ paymentType: CASH, amount: PRICE }], { key }))!;
    expect(again.id).toBe(first.id);
    await expect(sell([{ paymentType: CASH, amount: PRICE }], { key })).rejects.toMatchObject({ code: 'IDEMPOTENCY_PAYLOAD_MISMATCH' });
  });

  it('gives a chosen customer their points at once, like a register without a device', async () => {
    const customerId = (await prisma.customer.create({ data: { tenantId, customerCode: `NOD-${Date.now()}`, firstName: 'Deniz', lastName: 'Aksoy' } })).id;
    await completeSale(seller, {
      registerId,
      registerSessionId: sessionId,
      items: [{ variantId, quantity: 1, unitPrice: PRICE }],
      payments: [{ paymentType: CREDIT_CARD, amount: PRICE }],
      customerId,
      withoutDevice: true,
      idempotencyKey: `nodev-points-${Date.now()}`,
    });
    // 1% of 499,90, cut to two decimals.
    expect(Number((await prisma.loyaltyAccount.findUnique({ where: { customerId } }))?.pointsBalance)).toBe(4.99);
  });

  it('counts its cash in the drawer and its own line in the end of day report', async () => {
    const before = await calculateExpectedSessionCash(tenantId, sessionId);
    const reportBefore = (await getEndOfDaySummaryReport(admin, sessionId)).financials;
    await skip([{ paymentType: CASH, amount: 200 }, { paymentType: CREDIT_CARD, amount: PRICE - 200 }]);
    const after = await calculateExpectedSessionCash(tenantId, sessionId);
    const report = (await getEndOfDaySummaryReport(admin, sessionId)).financials;

    expect(after.expectedCash - before.expectedCash).toBe(200);
    expect(report.withoutDeviceSalesCount - reportBefore.withoutDeviceSalesCount).toBe(1);
    expect(Math.round((report.withoutDeviceSalesAmount - reportBefore.withoutDeviceSalesAmount) * 100)).toBe(Math.round(PRICE * 100));
    expect(report.salesCount - reportBefore.salesCount).toBe(1);
    expect(Math.round((report.totalSalesAmount - reportBefore.totalSalesAmount) * 100)).toBe(Math.round(PRICE * 100));
  });

  it('shows the sales on the register dashboard apart and filters the history to them', async () => {
    const skipped = await prisma.sale.findMany({ where: { tenantId, registerId, withoutDevice: true, status: 'COMPLETED' } });
    const stats = await getPosDashboardStats(admin, { registerId });
    expect(stats.withoutDeviceSaleCount).toBe(skipped.length);
    expect(Math.round(stats.withoutDeviceSalesAmount * 100)).toBe(Math.round(skipped.reduce((sum, s) => sum + Number(s.finalAmount), 0) * 100));
    expect(stats.saleCount).toBeGreaterThan(skipped.length);

    const only = await getSalesHistory(admin, { withoutDevice: true, limit: 100 });
    expect(only.items.length).toBe((await prisma.sale.count({ where: { tenantId, withoutDevice: true } })));
    expect(only.items.every((s: { withoutDevice: boolean }) => s.withoutDevice)).toBe(true);
    const all = await getSalesHistory(admin, { limit: 100 });
    expect(all.items.length).toBeGreaterThan(only.items.length);
  });

  // The register refuses any new sale while one waits for its receipt; the box must not be a way round it.
  it('is refused while a sale waits for its receipt on the register, like every other sale', async () => {
    const waiting = (await sell([{ paymentType: CREDIT_CARD, amount: PRICE }]))!;
    expect(waiting.status).toBe(SaleStatus.AWAITING_FISCAL);
    const before = await written();

    await expect(skip()).rejects.toMatchObject({ statusCode: 409, code: 'FISCAL_SALE_PENDING' });
    expect(await written()).toEqual(before);

    await cancelWaitingSale(admin, waiting.id);
    expect((await skip())!.status).toBe(SaleStatus.COMPLETED);
  });

  it('opens no card refund or job for the device when it is returned, and the stock comes back', async () => {
    const sale = (await skip([{ paymentType: CREDIT_CARD, amount: PRICE }]))!;
    const item = (await prisma.saleItem.findFirstOrThrow({ where: { saleId: sale.id } })).id;
    const before = await stock();
    const returned = (await processSalesReturn(seller, {
      saleId: sale.id,
      reason: 'Beden uymadı',
      items: [{ saleItemId: item, variantId, quantity: 1, isDamaged: false }],
    }))!;
    expect(await prisma.fiscalJob.count({ where: { saleId: sale.id } })).toBe(0);
    expect(await prisma.fiscalJob.count({ where: { returnId: returned.id } })).toBe(0);
    expect(await stock()).toBe(before + 1);
  });

  it('leaves the Z comparison as it was: only the device receipts are counted', async () => {
    const printed = (await sell([{ paymentType: CREDIT_CARD, amount: PRICE }]))!;
    await sendSaleToDevice(admin, printed.id);
    await skip([{ paymentType: CASH, amount: PRICE }]);
    await skip([{ paymentType: CREDIT_CARD, amount: PRICE }]);

    const z = await closeFiscalDay(admin, deviceId);
    expect(z.matched).toBe(true);
    expect(z.differences).toEqual([]);
  });

  it('grants the permission to ADMIN and MANAGER on a new store, lists it in the role screen and not for the staff', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.ADMIN).toContain('RETAIL_SALE_WITHOUT_DEVICE');
    expect(DEFAULT_ROLE_PERMISSIONS.MANAGER).toContain('RETAIL_SALE_WITHOUT_DEVICE');
    expect(DEFAULT_ROLE_PERMISSIONS.STORE_STAFF).not.toContain('RETAIL_SALE_WITHOUT_DEVICE');
    expect(PERMISSION_LABELS.RETAIL_SALE_WITHOUT_DEVICE).toEqual(['Kasa ve satış', 'Yazar kasaya göndermeden satış']);
  });
});

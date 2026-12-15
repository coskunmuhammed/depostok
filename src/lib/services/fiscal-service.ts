/**
 * Sales on a register with a fiscal device (ÖKC). The invariant everything here protects: a sale gets
 * at most one receipt. So the device's document id is stored before anything that can print, one caller
 * at a time owns a job, and an unanswered request is never repeated until the device or a person has
 * said what happened.
 */
import { FiscalJob, FiscalJobStatus, MovementType, PaymentType, Prisma, SaleStatus } from '@prisma/client';
import { withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { isManager } from '@/lib/manager';
import { formatZValue } from '@/lib/formatters';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { earnPointsInTx, restorePointsInTx } from '@/lib/services/loyalty-service';
import { restoreGiftCardsInTx } from '@/lib/services/gift-card-service';
import { fiscalProvider } from '@/lib/fiscal';
import { einvoiceProvider } from '@/lib/einvoice';
import type { InvoiceCustomer, InvoiceRequest } from '@/lib/einvoice/types';
import type { CardPayment, FiscalSaleRequest } from '@/lib/fiscal/types';

/** Longer than token, status, start and finalize together can take; after this a sender is presumed dead. */
const STALE_SENDING_MS = 10 * 60 * 1000;

const CARD_TYPES: PaymentType[] = [PaymentType.CREDIT_CARD, PaymentType.DEBIT_CARD];
/** Printed on the receipt as their own non-cash types: no money passes the drawer or the bank. */
const STORED_VALUE_TYPES: PaymentType[] = [PaymentType.GIFT_CARD, PaymentType.LOYALTY_POINTS];
const round = (n: number) => Math.round(n * 100) / 100;
const differs = (a: number, b: number) => Math.abs(a - b) > 0.005;

type Tx = Prisma.TransactionClient;

export function findActiveDevice(tx: Tx, registerId: string) {
  return tx.fiscalDevice.findFirst({ where: { registerId, isActive: true } });
}

/** A register with a sale waiting for its receipt takes no other sale, saved without the device or not. */
export async function assertNoWaitingSale(tx: Tx, registerId: string) {
  const waiting = await tx.sale.findFirst({
    where: { registerId, status: SaleStatus.AWAITING_FISCAL },
    select: { saleNumber: true },
  });
  if (waiting) {
    throw new AppError(
      `Bu kasada yazar kasada bekleyen bir satış var (${waiting.saleNumber}). Önce onu sonuçlandırın.`,
      409,
      'FISCAL_SALE_PENDING'
    );
  }
}

/** Refuses, before stock moves, a sale the register's device could not put on one receipt. */
export async function assertSellableOnDevice(
  tx: Tx,
  registerId: string,
  payments: Array<{ paymentType: PaymentType }>,
  vatRates: number[],
  invoiced: boolean
) {
  await assertNoWaitingSale(tx, registerId);
  const transfers = payments.filter((p) => p.paymentType === PaymentType.BANK_TRANSFER).length;
  const accepted: PaymentType[] = [PaymentType.CASH, ...CARD_TYPES, ...STORED_VALUE_TYPES, PaymentType.BANK_TRANSFER];
  if (payments.some((p) => !accepted.includes(p.paymentType))) {
    throw new AppError('Yazar kasalı kasada yalnız nakit, kart, hediye kartı, puan ve faturalı havale alınabilir.');
  }
  // A transfer is not collected on the register, so it needs an invoice and cannot share a sale with what is.
  if (transfers && (!invoiced || transfers !== payments.length)) {
    throw new AppError('Havale ile satış yalnız tamamı havale olan faturalı satışta yapılabilir.');
  }
  if (payments.filter((p) => CARD_TYPES.includes(p.paymentType)).length > 1) {
    throw new AppError('Yazar kasalı kasada bir satışta tek kart ödemesi alınabilir.');
  }
  if (vatRates.some((rate) => !Number.isInteger(rate))) {
    throw new AppError('Yazar kasa yalnız tam sayı KDV oranı kabul eder. Ürünün KDV oranını düzeltin.');
  }
}

const E_INVOICE_USER = "Bu alıcı e-Fatura'ya kayıtlı; e-Arşiv kesilemez. Bu müşteriye e-Fatura Nilvera portalından kesilmeli.";

/** Asked before the sale; when the integrator cannot answer, issuing the invoice asks again. */
export async function refuseEInvoiceUser(taxNumber: unknown) {
  const number = String(taxNumber ?? '').trim();
  if (!/^(\d{10}|\d{11})$/.test(number)) return;
  let registered = false;
  try {
    registered = await einvoiceProvider().isEInvoiceUser(number);
  } catch {
    return;
  }
  if (registered) throw new AppError(E_INVOICE_USER, 409, 'EINVOICE_USER');
}

/** A buyer with a VKN is a business: it documents a return with its own invoice, not with our gider pusulası. */
export function isBusinessBuyer(invoice: { status: string; customer?: unknown } | null | undefined) {
  return invoice?.status === 'ISSUED' && (invoice.customer as InvoiceCustomer).taxNumber.length === 10;
}

/** Refuses, before stock moves, an invoice that cannot be issued; returns the customer as it will be sent. */
export function assertInvoiceable(auth: AuthContext, input: InvoiceCustomer, onDevice: boolean): InvoiceCustomer {
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_EINVOICE_ISSUE')) {
    throw new AppError("Fatura kesmek için 'RETAIL_EINVOICE_ISSUE' yetkisi gereklidir.", 403);
  }
  if (!onDevice) throw new AppError('e-Arşiv faturası yalnız yazar kasalı kasada kesilir.');
  const text = (value: unknown) => String(value ?? '').trim();
  const customer = {
    taxNumber: text(input.taxNumber),
    name: text(input.name),
    taxOffice: text(input.taxOffice) || undefined,
    address: text(input.address),
    district: text(input.district),
    city: text(input.city),
    email: text(input.email) || undefined,
  };
  if (!/^(\d{10}|\d{11})$/.test(customer.taxNumber)) throw new AppError('Fatura için 10 haneli VKN ya da 11 haneli TCKN girin.');
  if (!customer.name || !customer.address || !customer.district || !customer.city) {
    throw new AppError('Fatura için ad ya da unvan, adres, ilçe ve il gereklidir.');
  }
  if (customer.taxNumber.length === 10 && !customer.taxOffice) throw new AppError('VKN ile faturada vergi dairesi gereklidir.');
  return customer;
}

async function loadSale(tx: Tx, saleId: string) {
  const sale = await tx.sale.findFirst({
    where: { id: saleId },
    include: {
      items: true,
      payments: true,
      fiscalDocument: true,
      eInvoice: true,
      fiscalJobs: { where: { kind: 'SALE' }, include: { device: true } },
    },
  });
  if (!sale) throw new AppError('Satış kaydı bulunamadı.', 404);
  return sale;
}

type LoadedSale = Awaited<ReturnType<typeof loadSale>>;

export function receiptRequest(
  sale: Pick<LoadedSale, 'items' | 'discount' | 'finalAmount' | 'payments' | 'eInvoice'>
): FiscalSaleRequest {
  const lines = sale.items.map((item) => ({
    name: [item.productNameSnapshot, item.sizeSnapshot, item.colorSnapshot].filter(Boolean).join(' '),
    quantity: item.quantity,
    unitPrice: Number(item.unitPrice),
    grossAmount: round(Number(item.unitPrice) * item.quantity),
    discount: Number(item.discountAmount),
    vatRate: Number(item.vatRate),
  }));
  const lineDiscounts = lines.reduce((sum, line) => sum + line.discount, 0);
  return {
    lines,
    cartDiscount: round(Number(sale.discount) - lineDiscounts),
    total: Number(sale.finalAmount),
    payments: sale.payments.map((p) => ({
      type: p.paymentType === 'CASH' || p.paymentType === 'GIFT_CARD' || p.paymentType === 'LOYALTY_POINTS' ? p.paymentType : 'CARD',
      amount: Number(p.amount),
    })),
    invoice: sale.eInvoice
      ? { ...(sale.eInvoice.customer as unknown as InvoiceCustomer), number: sale.eInvoice.number }
      : undefined,
  };
}

/** The invoice's lines carry what was actually charged, so the cart discount is shared out to the kuruş. */
export function invoiceLines(request: FiscalSaleRequest) {
  const net = request.lines.map((l) => Math.round((l.grossAmount - l.discount) * 100));
  const netTotal = net.reduce((sum, n) => sum + n, 0);
  let discountLeft = Math.round(request.cartDiscount * 100);
  let netLeft = netTotal;
  return request.lines.map((line, i) => {
    const share = netLeft ? Math.round((discountLeft * net[i]) / netLeft) : 0;
    discountLeft -= share;
    netLeft -= net[i];
    return { name: line.name, quantity: line.quantity, unitPrice: line.unitPrice, paid: (net[i] - share) / 100, vatRate: line.vatRate };
  });
}

/** Issues the sale's invoice. Returns why it is not issued, or null once it is. */
async function issueInvoice(auth: AuthContext, sale: LoadedSale): Promise<string | null> {
  const invoice = sale.eInvoice!;
  const company = await withTenantTransaction(auth.tenantId, (tx) =>
    tx.company.findFirst({ where: { branches: { some: { warehouses: { some: { id: sale.warehouseId } } } } } })
  );
  if (!company?.taxNumber) return 'Şirketin vergi numarası kayıtlı olmadığı için fatura kesilemiyor.';
  const request: InvoiceRequest = {
    seller: {
      taxNumber: company.taxNumber,
      name: company.name,
      taxOffice: company.taxOffice ?? undefined,
      address: company.address ?? undefined,
    },
    customer: invoice.customer as unknown as InvoiceCustomer,
    lines: invoiceLines(receiptRequest(sale)),
    issuedAt: sale.createdAt,
  };
  try {
    if (await einvoiceProvider().isEInvoiceUser(request.customer.taxNumber)) return `${E_INVOICE_USER} Satışı iptal edin.`;
  } catch (error) {
    return `Entegratörden fatura alınamadı (${(error as Error).message}). Ödeme fişe geçmedi; yeniden deneyin.`;
  }
  const result = await einvoiceProvider().issue(invoice.id, request);
  if (result.kind !== 'issued') {
    return result.kind === 'rejected'
      ? `Entegratör faturayı kabul etmedi: ${result.message}. Ödeme fişe geçmedi.`
      : `Entegratörden fatura alınamadı (${result.message}). Ödeme fişe geçmedi; yeniden deneyin.`;
  }
  const issued = { status: 'ISSUED' as const, number: result.number };
  await withTenantTransaction(auth.tenantId, async (tx) => {
    await tx.eInvoice.update({ where: { id: invoice.id }, data: issued });
    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'EINVOICE_ISSUED',
        entity: 'Sale',
        entityId: sale.id,
        details: { saleNumber: sale.saleNumber, ettn: invoice.id, number: result.number },
      },
      tx
    );
  });
  Object.assign(invoice, issued);
  return null;
}

function paidBy(sale: LoadedSale) {
  const sum = (match: (type: PaymentType) => boolean) =>
    round(sale.payments.filter((p) => match(p.paymentType)).reduce((s, p) => s + Number(p.amount), 0));
  return {
    cashTotal: sum((t) => t === PaymentType.CASH),
    cardTotal: sum((t) => CARD_TYPES.includes(t)),
  };
}

export interface FiscalState {
  saleId: string;
  saleNumber: string;
  saleStatus: SaleStatus;
  total: number;
  jobStatus: FiscalJobStatus | null;
  message: string | null;
  receiptNo: string | null;
  /** Set once the e-Arşiv invoice exists. */
  invoiceNo?: string | null;
}

function stateOf(sale: LoadedSale): FiscalState {
  const job = sale.fiscalJobs[0];
  return {
    saleId: sale.id,
    saleNumber: sale.saleNumber,
    saleStatus: sale.status,
    total: Number(sale.finalAmount),
    jobStatus: job?.status ?? null,
    message: job?.lastError ?? null,
    receiptNo: sale.fiscalDocument?.receiptNo ?? null,
    invoiceNo: sale.eInvoice?.status === 'ISSUED' ? (sale.eInvoice.number ?? sale.eInvoice.id) : null,
  };
}

export function getFiscalState(auth: AuthContext, saleId: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => stateOf(await loadSale(tx, saleId)));
}

/** Takes the job for this caller. A second caller, or a second click, gets null. */
async function claim(auth: AuthContext, job: FiscalJob, allowed: FiscalJobStatus[]) {
  const stale = job.status === 'SENDING' && job.claimedAt! < new Date(Date.now() - STALE_SENDING_MS);
  const was: FiscalJobStatus = stale ? 'UNKNOWN' : job.status;
  if (!allowed.includes(was)) return null;
  const claimed = await withTenantTransaction(auth.tenantId, (tx) =>
    tx.fiscalJob.updateMany({
      where: { id: job.id, status: job.status, claimedAt: job.claimedAt },
      data: { status: 'SENDING', claimedAt: new Date(), attempts: { increment: 1 } },
    })
  );
  return claimed.count === 1 ? was : null;
}

/** Records what became of a job, in the job and in the audit log. */
function setJob(
  auth: AuthContext,
  jobId: string,
  status: FiscalJobStatus,
  message: string | null,
  extra: { documentId?: string | null; cardPayment?: CardPayment } = {}
) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const job = await tx.fiscalJob.update({
      where: { id: jobId },
      data: {
        status,
        lastError: message,
        documentId: extra.documentId,
        cardPayment: extra.cardPayment ? { ...extra.cardPayment } : undefined,
      },
    });
    await auditResult(tx, auth, job, status, message);
  });
}

function auditResult(tx: Tx, auth: AuthContext, job: FiscalJob, status: FiscalJobStatus, message: string | null) {
  return createAuditLog(
    {
      tenantId: auth.tenantId,
      userId: auth.userId,
      action: 'FISCAL_JOB_RESULT',
      entity: job.kind === 'REFUND' ? 'SalesReturn' : 'Sale',
      entityId: job.returnId ?? job.saleId,
      details: { kind: job.kind, status, message },
    },
    tx
  );
}

interface Printed {
  receiptNo: string;
  total: number;
  vatTotal: number | null;
  cardPayment?: CardPayment;
  /** The number was typed from the slip, not read from the device. */
  typed?: boolean;
}

async function completeWithReceipt(auth: AuthContext, saleId: string, jobId: string, printed: Printed) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const sale = await loadSale(tx, saleId);
    if (sale.status !== SaleStatus.AWAITING_FISCAL) throw new AppError('Bu satış fiş beklemiyor.', 409);
    const job = sale.fiscalJobs[0];
    const zNo = Number(printed.receiptNo.split('_')[0]);

    await tx.fiscalDocument.create({
      data: {
        tenantId: auth.tenantId,
        deviceId: job.deviceId,
        saleId,
        documentId: job.documentId!,
        receiptNo: printed.receiptNo,
        zNo,
        total: printed.total,
        vatTotal: printed.vatTotal,
        ...paidBy(sale),
        cardPayment: printed.cardPayment ? { ...printed.cardPayment } : (job.cardPayment ?? Prisma.JsonNull),
      },
    });
    await tx.sale.update({ where: { id: saleId }, data: { status: SaleStatus.COMPLETED, completedAt: new Date() } });
    await earnPointsInTx(tx, auth.tenantId, saleId);
    await tx.fiscalJob.update({ where: { id: jobId }, data: { status: 'DONE', lastError: null } });

    // The device works out VAT itself; ours is before any cart discount, so it is scaled to compare.
    const beforeCartDiscount = sale.items.reduce((sum, i) => sum + Number(i.lineTotal), 0);
    const ownVat = beforeCartDiscount ? (Number(sale.vatAmount) * Number(sale.finalAmount)) / beforeCartDiscount : 0;
    const totalOff = differs(printed.total, Number(sale.finalAmount));
    const vatOff = printed.vatTotal !== null && Math.abs(printed.vatTotal - ownVat) > 0.01 * sale.items.length;
    if (totalOff || vatOff) {
      await tx.notification.create({
        data: {
          tenantId: auth.tenantId,
          type: 'FISCAL_MISMATCH',
          severity: 'CRITICAL',
          title: `Fiş tutarı farklı (${sale.saleNumber})`,
          message: `Fiş ${printed.receiptNo}: yazar kasa toplam ${printed.total.toFixed(2)} ₺, KDV ${printed.vatTotal?.toFixed(2) ?? '-'} ₺; depostok toplam ${Number(sale.finalAmount).toFixed(2)} ₺, KDV ${ownVat.toFixed(2)} ₺.`,
          entityType: 'Sale',
          entityId: saleId,
          deduplicationKey: `FISCAL_MISMATCH_${saleId}`,
        },
      });
    }

    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'FISCAL_RECEIPT_ISSUED',
        entity: 'Sale',
        entityId: saleId,
        details: { saleNumber: sale.saleNumber, receiptNo: printed.receiptNo, typed: !!printed.typed },
      },
      tx
    );
  });
}

const PRINTED_NUMBER_UNKNOWN = 'Fiş cihazdan çıkmış ama numarası alınamadı. Fişin üzerindeki Z ve fiş numarasını girin.';
const OUTCOME_UNKNOWN =
  'Fişin kesilip kesilmediği bilinmiyor. Yazar kasayı ve basılı fişi kontrol edin; aynı satış yeniden gönderilmez.';

function requireSeller(auth: AuthContext) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_SALE_CREATE')) {
    throw new AppError("Bu işlem için 'RETAIL_SALE_CREATE' yetkisi gereklidir.", 403);
  }
}

/** Sends a waiting sale to the register, or resumes it safely. */
export async function sendSaleToDevice(auth: AuthContext, saleId: string): Promise<FiscalState> {
  requireSeller(auth);
  const sale = await withTenantTransaction(auth.tenantId, (tx) => loadSale(tx, saleId));
  const job = sale.fiscalJobs[0];
  if (!job || sale.status !== SaleStatus.AWAITING_FISCAL) return stateOf(sale);
  const provider = fiscalProvider();

  const was = await claim(auth, job, ['PENDING', 'FAILED', 'UNKNOWN', 'PAID']);
  if (!was) return getFiscalState(auth, saleId);

  // What the job falls back to if the device cannot be asked: nothing new has been learned.
  let before: FiscalJobStatus = was === 'PENDING' ? 'FAILED' : was;
  const serial = job.device.serialNo;
  try {
    if (sale.eInvoice && sale.eInvoice.status !== 'ISSUED') {
      // Invoice first: without it nothing is collected on the register.
      const problem = await issueInvoice(auth, sale);
      if (problem) {
        await setJob(auth, job.id, 'FAILED', problem);
        return getFiscalState(auth, saleId);
      }
    }

    // A transfer never passes through the register; its invoice is the sale's only document.
    if (sale.payments.every((p) => p.paymentType === PaymentType.BANK_TRANSFER)) {
      await withTenantTransaction(auth.tenantId, async (tx) => {
        await tx.sale.update({ where: { id: saleId }, data: { status: SaleStatus.COMPLETED, completedAt: new Date() } });
        await earnPointsInTx(tx, auth.tenantId, saleId);
        const done = await tx.fiscalJob.update({ where: { id: job.id }, data: { status: 'DONE', lastError: null } });
        await auditResult(tx, auth, done, 'DONE', null);
      });
      return getFiscalState(auth, saleId);
    }

    let documentId = job.documentId;

    if (documentId) {
      const state = await provider.status(serial);
      if (state.activeDocumentId !== documentId) {
        const read = await provider.findReceipt(serial, documentId).catch(() => null);
        if (read) {
          await completeWithReceipt(auth, saleId, job.id, { ...read, vatTotal: null });
          return getFiscalState(auth, saleId);
        }
        const outcome = state.documentOutcome(documentId);
        if (outcome === 'completed') {
          await setJob(auth, job.id, 'NEEDS_NUMBER', PRINTED_NUMBER_UNKNOWN);
          return getFiscalState(auth, saleId);
        }
        // Only a document the device cancelled, or one it refused to print, may be replaced by a new one.
        if (outcome !== 'cancelled' && was !== 'FAILED') {
          await setJob(auth, job.id, 'UNKNOWN', OUTCOME_UNKNOWN);
          return getFiscalState(auth, saleId);
        }
        documentId = null;
      }
    }

    if (!documentId) {
      const started = await provider.startDocument(serial);
      // A start whose answer was lost leaves its document open, and a register has only one sale waiting.
      documentId = started.ok
        ? started.documentId
        : ((await provider.status(serial).catch(() => null))?.activeDocumentId ?? null);
      if (!documentId) {
        const reason = started.ok ? '' : started.message;
        await setJob(auth, job.id, 'FAILED', `Yazar kasada belge açılamadı: ${reason}`, { documentId: null });
        return getFiscalState(auth, saleId);
      }
      await withTenantTransaction(auth.tenantId, (tx) =>
        tx.fiscalJob.update({ where: { id: job.id }, data: { documentId } })
      );
    }

    // From here a receipt may exist, so whatever goes wrong must not read as "nothing was printed".
    before = 'UNKNOWN';
    const result = await provider.finalize(serial, documentId, receiptRequest(sale));
    if (result.kind === 'printed') {
      await completeWithReceipt(auth, saleId, job.id, result);
    } else if (result.kind === 'paidNotPrinted') {
      await setJob(auth, job.id, 'PAID', `Kart çekildi, fiş basılamadı: ${result.message}. Kağıdı ya da pili kontrol edip yeniden deneyin.`, {
        cardPayment: result.cardPayment,
      });
    } else if (result.kind === 'rejected') {
      // A charged card stays charged even if this later attempt is refused.
      await setJob(auth, job.id, was === 'PAID' ? 'PAID' : 'FAILED', `Yazar kasa satışı kabul etmedi: ${result.message}`);
    } else {
      await setJob(auth, job.id, 'UNKNOWN', `${OUTCOME_UNKNOWN} (${result.message})`);
    }
  } catch (error) {
    await setJob(auth, job.id, before, error instanceof AppError ? error.message : OUTCOME_UNKNOWN);
    if (!(error instanceof AppError)) throw error;
  }
  return getFiscalState(auth, saleId);
}

async function loadWaiting(auth: AuthContext, saleId: string) {
  const sale = await withTenantTransaction(auth.tenantId, (tx) => loadSale(tx, saleId));
  if (sale.status !== SaleStatus.AWAITING_FISCAL || !sale.fiscalJobs[0]) {
    throw new AppError('Bu satış fiş beklemiyor.', 409);
  }
  return { sale, job: sale.fiscalJobs[0] };
}

/** Gives up on a sale that certainly has no receipt: closes the open document and returns the stock. */
export async function cancelWaitingSale(auth: AuthContext, saleId: string): Promise<FiscalState> {
  requireSeller(auth);
  const { sale, job } = await loadWaiting(auth, saleId);
  const was = await claim(auth, job, ['PENDING', 'FAILED']);
  if (!was) {
    throw new AppError('Fişin kesilmediği kesinleşmeden satış iptal edilemez. Önce yeniden deneyerek cihazı sorgulayın.', 409);
  }

  const release = async (message: string, status: FiscalJobStatus = was) => {
    await setJob(auth, job.id, status, message);
    return new AppError(message, 409);
  };

  const neverReachedDevice = sale.eInvoice && sale.eInvoice.status !== 'ISSUED';
  if (!job.documentId && job.attempts && !neverReachedDevice) {
    // A lost start may have left a document open. If it cannot be closed now, the next sale takes it over.
    const provider = fiscalProvider();
    const open = (await provider.status(job.device.serialNo).catch(() => null))?.activeDocumentId;
    if (open) await provider.cancelDocument(job.device.serialNo, open);
  }

  if (job.documentId) {
    const provider = fiscalProvider();
    let state;
    try {
      state = await provider.status(job.device.serialNo);
    } catch (error) {
      throw await release(`Yazar kasadaki açık belge kapatılamadı: ${(error as Error).message}`);
    }
    if (state.documentOutcome(job.documentId) === 'completed') {
      throw await release(PRINTED_NUMBER_UNKNOWN, 'NEEDS_NUMBER');
    }
    if (state.activeDocumentId === job.documentId) {
      const cancelled = await provider.cancelDocument(job.device.serialNo, job.documentId);
      if (cancelled.kind !== 'done') {
        throw await release(`Yazar kasadaki açık belge kapatılamadı: ${cancelled.message}`);
      }
    }
  }

  // The invoice may exist even if its answer was lost, so the integrator is asked before anything is undone.
  if (sale.eInvoice) {
    const integrator = einvoiceProvider();
    let existing;
    try {
      existing = await integrator.find(sale.eInvoice.id);
    } catch (error) {
      throw await release(`Fatura durumu sorulamadığı için satış iptal edilemiyor: ${(error as Error).message}`);
    }
    if (existing && !existing.cancelled) {
      const cancelled = await integrator.cancel(sale.eInvoice.id);
      if (cancelled.kind !== 'done') throw await release(`Fatura iptal edilemedi: ${cancelled.message}`);
    }
  }

  await withTenantTransaction(auth.tenantId, async (tx) => {
    if (sale.eInvoice) await tx.eInvoice.update({ where: { id: sale.eInvoice.id }, data: { status: 'CANCELLED' } });
    const sold = await tx.stockMovement.findFirst({ where: { saleId, type: MovementType.SATIS }, include: { items: true } });
    await executeStockMovement(tx, {
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: MovementType.SATIS_IADE,
      targetWarehouseId: sale.warehouseId,
      documentNo: sale.saleNumber,
      notes: `Fişi kesilmeyen satışın iptali (${sale.saleNumber})`,
      idempotencyKey: `FISCAL_CANCEL_${saleId}`,
      saleId,
      isReversal: true,
      reversalOfMovementId: sold?.id,
      items: sale.items.map((i) => ({
        variantId: i.variantId,
        targetLocationId: i.sourceLocationId!,
        quantity: i.quantity,
      })),
    });
    await tx.sale.update({ where: { id: saleId }, data: { status: SaleStatus.CANCELLED, cancelledAt: new Date() } });
    await restoreGiftCardsInTx(tx, auth.tenantId, saleId);
    await restorePointsInTx(tx, auth.tenantId, saleId);
    await tx.fiscalJob.update({ where: { id: job.id }, data: { status: 'CANCELLED', lastError: null } });
    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'FISCAL_SALE_CANCELLED',
        entity: 'Sale',
        entityId: saleId,
        details: { saleNumber: sale.saleNumber },
      },
      tx
    );
  });
  return getFiscalState(auth, saleId);
}

/** The cashier reads the number off a receipt whose answer never arrived. */
export async function confirmReceiptNumber(auth: AuthContext, saleId: string, receiptNo: string): Promise<FiscalState> {
  requireSeller(auth);
  const match = /^\s*(\d{1,4})\s*[_/ -]\s*(\d{1,4})\s*$/.exec(receiptNo ?? '');
  if (!match) throw new AppError('Z numarasını ve fiş numarasını 0023_0004 biçiminde girin.');
  const normalized = `${match[1].padStart(4, '0')}_${match[2].padStart(4, '0')}`;

  const { sale, job } = await loadWaiting(auth, saleId);
  const was = await claim(auth, job, ['UNKNOWN', 'NEEDS_NUMBER']);
  if (!was) throw new AppError('Bu satış için elle fiş numarası girilemez.', 409);
  try {
    // The device's own number wins over a typed one whenever it can still be read.
    const read = job.documentId
      ? await fiscalProvider().findReceipt(job.device.serialNo, job.documentId).catch(() => null)
      : null;
    await completeWithReceipt(auth, saleId, job.id, {
      ...(read ?? { receiptNo: normalized, total: Number(sale.finalAmount), typed: true }),
      vatTotal: null,
    });
  } catch (error) {
    await setJob(auth, job.id, was, job.lastError);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError('Bu fiş numarası başka bir satışta kayıtlı.', 409);
    }
    throw error;
  }
  return getFiscalState(auth, saleId);
}

/** A manager states, after looking at the register, that no receipt came out. */
export async function declareNotPrinted(auth: AuthContext, saleId: string): Promise<FiscalState> {
  if (!isManager(auth.roles, auth.permissions)) {
    throw new AppError('Fişin kesilmediğini yalnız yönetici onaylayabilir.', 403);
  }
  const { job } = await loadWaiting(auth, saleId);
  const was = await claim(auth, job, ['UNKNOWN']);
  if (!was) throw new AppError('Bu satışın sonucu belirsiz değil.', 409);

  if (job.documentId) {
    // The device's own word wins over a person's when it can still be heard.
    const provider = fiscalProvider();
    const state = await provider.status(job.device.serialNo).catch(() => null);
    const read = await provider.findReceipt(job.device.serialNo, job.documentId).catch(() => null);
    if (read || state?.documentOutcome(job.documentId) === 'completed') {
      await setJob(auth, job.id, 'NEEDS_NUMBER', PRINTED_NUMBER_UNKNOWN);
      throw new AppError(PRINTED_NUMBER_UNKNOWN, 409);
    }
  }
  await setJob(auth, job.id, 'FAILED', 'Yönetici: fiş basılmadı.');
  await withTenantTransaction(auth.tenantId, (tx) =>
    createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'FISCAL_DECLARED_NOT_PRINTED',
        entity: 'Sale',
        entityId: saleId,
        details: { documentId: job.documentId },
      },
      tx
    )
  );
  return getFiscalState(auth, saleId);
}

/** Records the card money owed back for a return; runs after the return is committed. */
export async function queueCardRefund(tx: Tx, auth: AuthContext, saleId: string, returnId: string, refundAmount: number) {
  const document = await tx.fiscalDocument.findFirst({ where: { saleId } });
  if (!document) return;
  const earlier = await tx.fiscalJob.aggregate({ where: { saleId, kind: 'REFUND' }, _sum: { amount: true } });
  const amount = round(Math.min(refundAmount, Number(document.cardTotal) - Number(earlier._sum.amount ?? 0)));
  if (amount <= 0) return;
  await tx.fiscalJob.create({
    data: { tenantId: auth.tenantId, deviceId: document.deviceId, saleId, returnId, kind: 'REFUND', amount },
  });
}

function requireReturner(auth: AuthContext) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_SALE_RETURN') && !auth.permissions.includes('SALE_RETURN')) {
    throw new AppError("Bu işlem için 'RETAIL_SALE_RETURN' yetkisi gereklidir.", 403);
  }
}

function loadRefund(auth: AuthContext, returnId: string) {
  return withTenantTransaction(auth.tenantId, (tx) =>
    tx.fiscalJob.findFirst({
      where: { returnId },
      include: { device: true, sale: { include: { fiscalDocument: true } } },
    })
  );
}

const REFUND_HELD = 'Kısmi kart iadesi gün sonunu bekliyor: Z raporu alınınca bankaya gönderilir.';
const REFUND_DEVICE_GONE =
  'Kartın çekildiği cihaz artık bağlı değil. İadeyi bankadan yapıp "İade yapıldı" ile kapatın.';

/** Voids or refunds the card payment on the register. An unanswered request is never sent again. */
export async function sendCardRefund(auth: AuthContext, returnId: string) {
  requireReturner(auth);
  const job = await loadRefund(auth, returnId);
  if (!job) return null;
  await refundCardJob(auth, job);
  const after = await loadRefund(auth, returnId);
  return { returnId, status: after!.status, amount: Number(after!.amount), message: after!.lastError };
}

async function refundCardJob(auth: AuthContext, job: NonNullable<Awaited<ReturnType<typeof loadRefund>>>) {
  const document = job.sale.fiscalDocument!;
  const card = (document.cardPayment ?? {}) as CardPayment;
  const amount = Number(job.amount);
  const partial = differs(amount, Number(document.cardTotal));
  // A later Z or receipt proves the day closed too: the Z of that day may never have reached the app.
  const dayClosed = await withTenantTransaction(
    auth.tenantId,
    async (tx) =>
      !!(await tx.fiscalZReport.findFirst({ where: { deviceId: job.deviceId, zNo: { gte: document.zNo } } })) ||
      !!(await tx.fiscalDocument.findFirst({ where: { deviceId: job.deviceId, zNo: { gt: document.zNo } } }))
  );
  // Before day end the register turns any refund into a void of the whole payment, so a part has to wait.
  if (job.device.isActive && !dayClosed && partial) {
    await withTenantTransaction(auth.tenantId, (tx) =>
      tx.fiscalJob.updateMany({ where: { id: job.id, status: 'PENDING' }, data: { lastError: REFUND_HELD } })
    );
    return;
  }
  if (!(await claim(auth, job, ['PENDING', 'FAILED']))) return;
  if (!job.device.isActive) {
    await setJob(auth, job.id, 'FAILED', REFUND_DEVICE_GONE);
    return;
  }

  const provider = fiscalProvider();
  // A void undoes the whole payment before day end; anything else is a refund.
  let result =
    !dayClosed && card.transactionId !== undefined
      ? await provider.voidCardPayment(job.device.serialNo, card.transactionId)
      : null;
  if (!result || result.kind === 'rejected') {
    if (card.bankId !== undefined && card.bankReferenceNo) {
      result = await provider.refundCard(job.device.serialNo, amount, card.bankId, card.bankReferenceNo);
    } else {
      result ??= { kind: 'rejected', message: 'Ödemenin banka referansı kayıtlı değil; iadeyi yazar kasadan yapın.' };
    }
  }

  if (result.kind === 'done') {
    if (result.voidedAll && partial) await recordWholeVoid(auth, job.id, job.sale.saleNumber, amount, Number(document.cardTotal));
    await setJob(auth, job.id, 'DONE', null);
  } else if (result.kind === 'rejected') {
    await setJob(auth, job.id, 'FAILED', `Kart iadesi yapılamadı: ${result.message}`);
  } else {
    await setJob(auth, job.id, 'UNKNOWN', `Kart iadesinin sonucu bilinmiyor (${result.message}). Yazar kasadan kontrol edin; yeniden gönderilmez.`);
  }
}

/** The bank had not closed the day after all: the books must say the whole payment went back. */
function recordWholeVoid(auth: AuthContext, jobId: string, saleNumber: string, asked: number, returned: number) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    await tx.fiscalJob.update({ where: { id: jobId }, data: { amount: returned } });
    await tx.notification.create({
      data: {
        tenantId: auth.tenantId,
        type: 'FISCAL_REFUND_VOIDED_ALL',
        severity: 'CRITICAL',
        title: `Kartın tamamı iade edildi (${saleNumber})`,
        message: `${asked.toFixed(2)} ₺ iade istendi, yazar kasa ${returned.toFixed(2)} ₺ tutarındaki ödemenin tamamını iptal etti. Farkı müşteriden tahsil edin.`,
        entityType: 'FiscalJob',
        entityId: jobId,
        deduplicationKey: `FISCAL_REFUND_VOIDED_ALL_${jobId}`,
      },
    });
  });
}

/** A manager settles a card refund from what the register or the bank shows. */
export async function settleCardRefund(auth: AuthContext, returnId: string, done: boolean) {
  if (!isManager(auth.roles, auth.permissions)) throw new AppError('Kart iadesini yalnız yönetici kapatabilir.', 403);
  const job = await loadRefund(auth, returnId);
  if (!job) throw new AppError('Kart iadesi bulunamadı.', 404);
  if (!(await claim(auth, job, ['UNKNOWN', 'FAILED']))) throw new AppError('Bu kart iadesi beklemiyor.', 409);
  await setJob(auth, job.id, done ? 'DONE' : 'FAILED', done ? null : 'Yönetici: iade yapılmadı.');
  await withTenantTransaction(auth.tenantId, (tx) =>
    createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: done ? 'FISCAL_REFUND_CONFIRMED' : 'FISCAL_REFUND_NOT_DONE',
        entity: 'SalesReturn',
        entityId: returnId,
        details: { amount: Number(job.amount) },
      },
      tx
    )
  );
  return { returnId, status: done ? 'DONE' : 'FAILED' };
}

/** Everything a cashier still has to finish: sales without a receipt and refunds not yet made. */
export function listUnfinished(auth: AuthContext, registerId?: string) {
  requireSeller(auth);
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const sales = await tx.sale.findMany({
      where: { status: SaleStatus.AWAITING_FISCAL, ...(registerId ? { registerId } : {}) },
      include: { fiscalJobs: { where: { kind: 'SALE' } } },
      orderBy: { createdAt: 'asc' },
    });
    const refunds = await tx.fiscalJob.findMany({
      where: { kind: 'REFUND', status: { not: 'DONE' }, ...(registerId ? { device: { registerId } } : {}) },
      include: { return: true },
      orderBy: { createdAt: 'asc' },
    });
    return {
      sales: sales.map((s) => ({
        saleId: s.id,
        saleNumber: s.saleNumber,
        saleStatus: s.status,
        total: Number(s.finalAmount),
        jobStatus: s.fiscalJobs[0]?.status ?? null,
        message: s.fiscalJobs[0]?.lastError ?? null,
        receiptNo: null,
      })),
      refunds: refunds.map((j) => ({
        returnId: j.returnId!,
        returnNumber: j.return!.returnNumber,
        amount: Number(j.amount),
        status: j.status,
        message: j.lastError,
      })),
    };
  });
}

function requireDeviceManager(auth: AuthContext) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_FISCAL_DEVICE_MANAGE')) {
    throw new AppError("Yazar kasa tanımlamak için 'RETAIL_FISCAL_DEVICE_MANAGE' yetkisi gereklidir.", 403);
  }
}

/** Every register with its device and recent Z reports. */
export function listDevices(auth: AuthContext) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const registers = await tx.cashRegister.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        fiscalDevices: {
          select: {
            id: true,
            serialNo: true,
            isActive: true,
            zReports: { orderBy: { createdAt: 'desc' }, take: 10 },
            documents: { select: { zNo: true }, distinct: ['zNo'] },
          },
          orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
        },
      },
      orderBy: { code: 'asc' },
    });
    const reported = await tx.fiscalZReport.findMany({ select: { deviceId: true, zNo: true } });
    const open = (deviceId: string, zNo: number) => !reported.some((r) => r.deviceId === deviceId && r.zNo === zNo);
    return registers.map(({ fiscalDevices, ...register }) => {
      const [current, ...replaced] = fiscalDevices;
      return {
        ...register,
        fiscalDevice: current
          ? {
              id: current.id,
              serialNo: current.serialNo,
              isActive: current.isActive,
              zReports: fiscalDevices
                .flatMap((d) => d.zReports.map((report) => ({ ...report, serialNo: d.serialNo })))
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .slice(0, 10),
              // A replaced register whose last day is not in the app yet: its Z is typed from paper.
              replaced: replaced
                .filter((d) => d.documents.some((doc) => open(d.id, doc.zNo)))
                .map((d) => ({ id: d.id, serialNo: d.serialNo })),
            }
          : null,
      };
    });
  });
}

export async function saveDevice(auth: AuthContext, input: { registerId: string; serialNo: string; isActive: boolean }) {
  requireDeviceManager(auth);
  const serialNo = String(input.serialNo ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6,20}$/.test(serialNo)) throw new AppError('Cihazın mali sicil numarasını girin (ör. FU00001234).');

  return withTenantTransaction(auth.tenantId, async (tx) => {
    const register = await tx.cashRegister.findFirst({ where: { id: input.registerId }, include: { fiscalDevices: true } });
    if (!register) throw new AppError('Kasa bulunamadı.', 404);
    if (register.fiscalDevices.length) {
      const open = await tx.sale.count({ where: { registerId: register.id, status: SaleStatus.AWAITING_FISCAL } });
      if (open) throw new AppError('Bu kasada fiş bekleyen satış varken cihaz değiştirilemez.', 409);
    }
    await tx.fiscalDevice.updateMany({
      where: { registerId: register.id, serialNo: { not: serialNo }, isActive: true },
      data: { isActive: false },
    });
    const device = await tx.fiscalDevice.upsert({
      where: { registerId_serialNo: { registerId: register.id, serialNo } },
      create: { tenantId: auth.tenantId, registerId: register.id, serialNo, isActive: !!input.isActive },
      update: { isActive: !!input.isActive },
    });
    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'FISCAL_DEVICE_SAVE',
        entity: 'FiscalDevice',
        entityId: device.id,
        details: { registerCode: register.code, serialNo, isActive: device.isActive },
      },
      tx
    );
    return device;
  });
}

export interface ManualZ {
  zNo: number;
  total: number;
  cash: number;
  card: number;
}

/** Takes the device's Z report, or records the one typed from paper, and matches it against our receipts. */
export async function closeFiscalDay(auth: AuthContext, deviceId: string, manual?: ManualZ) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_REGISTER_CLOSE')) {
    throw new AppError("Gün sonu için 'RETAIL_REGISTER_CLOSE' yetkisi gereklidir.", 403);
  }
  const device = await withTenantTransaction(auth.tenantId, async (tx) => {
    const found = await tx.fiscalDevice.findFirst({ where: { id: deviceId } });
    if (!found) throw new AppError('Yazar kasa bulunamadı.', 404);
    const unfinished = await tx.sale.count({
      where: { registerId: found.registerId, status: SaleStatus.AWAITING_FISCAL },
    });
    if (unfinished) throw new AppError('Fiş bekleyen satış sonuçlanmadan Z raporu alınamaz.', 409);
    return found;
  });

  let z: ManualZ & { receiptCount?: number; invoiceCount?: number; invoiceTotal?: number };
  if (manual) {
    z = manual;
    if (![z.zNo, z.total, z.cash, z.card].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) || !Number.isInteger(z.zNo)) {
      throw new AppError('Z numarası ve toplamlar sayı olmalıdır.');
    }
  } else {
    z = await fiscalProvider().takeZReport(device.serialNo);
  }

  const saved = await withTenantTransaction(auth.tenantId, async (tx) => {
    if (await tx.fiscalZReport.findFirst({ where: { deviceId, zNo: z.zNo } })) {
      throw new AppError(`${z.zNo} numaralı Z raporu zaten kayıtlı.`, 409);
    }
    const totals = (sale?: Prisma.SaleWhereInput) =>
      tx.fiscalDocument.aggregate({
        where: { deviceId, zNo: z.zNo, ...(sale ? { sale } : {}) },
        _count: true,
        _sum: { total: true, cashTotal: true, cardTotal: true },
      });
    const [all, receipts, invoiced] = [
      await totals(),
      await totals({ eInvoice: { is: null } }),
      await totals({ eInvoice: { isNot: null } }),
    ];
    const own = {
      receiptCount: receipts._count,
      total: Number(receipts._sum.total ?? 0),
      invoiceCount: invoiced._count,
      invoiceTotal: Number(invoiced._sum.total ?? 0),
      cash: Number(all._sum.cashTotal ?? 0),
      card: Number(all._sum.cardTotal ?? 0),
    };
    const labels = {
      receiptCount: 'Fiş sayısı',
      total: 'Satış toplamı',
      invoiceCount: 'e-Arşiv belge sayısı',
      invoiceTotal: 'e-Arşiv toplamı',
      cash: 'Nakit',
      card: 'Kart',
    } as const;
    const differences = (Object.keys(labels) as Array<keyof typeof labels>)
      .filter((key) => z[key] !== undefined && differs(z[key]!, own[key]))
      .map((key) => ({ field: labels[key], device: z[key]!, own: own[key] }));

    const report = await tx.fiscalZReport.create({
      data: {
        tenantId: auth.tenantId,
        deviceId,
        zNo: z.zNo,
        source: manual ? 'MANUAL' : 'DEVICE',
        deviceTotals: { ...z },
        ownTotals: own,
        differences,
        matched: differences.length === 0,
        createdById: auth.userId,
      },
    });
    if (!report.matched) {
      await tx.notification.create({
        data: {
          tenantId: auth.tenantId,
          type: 'FISCAL_Z_MISMATCH',
          severity: 'WARNING',
          title: `Z raporu tutmuyor (Z ${z.zNo})`,
          message: differences
            .map((d) => `${d.field}: yazar kasa ${formatZValue(d.field, d.device)}, depostok ${formatZValue(d.field, d.own)}`)
            .join('; '),
          entityType: 'FiscalZReport',
          entityId: report.id,
          deduplicationKey: `FISCAL_Z_${report.id}`,
        },
      });
    }
    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'FISCAL_Z_REPORT',
        entity: 'FiscalZReport',
        entityId: report.id,
        details: { zNo: z.zNo, matched: report.matched, source: report.source },
      },
      tx
    );
    return report;
  });

  // This day and any before it are closed: the partial card refunds that waited go to the bank now.
  const held = await withTenantTransaction(auth.tenantId, (tx) =>
    tx.fiscalJob.findMany({
      where: { deviceId, kind: 'REFUND', status: 'PENDING', sale: { fiscalDocument: { zNo: { lte: z.zNo } } } },
      select: { returnId: true },
    })
  );
  for (const { returnId } of held) {
    try {
      await refundCardJob(auth, (await loadRefund(auth, returnId!))!);
    } catch (error) {
      // The Z report stands either way; the refund stays listed as unfinished.
      console.error('Card refund error:', error);
    }
  }
  return saved;
}

/** Whether the register's device answers now, so the till can warn before a sale is rung up. */
export async function checkConnection(auth: AuthContext, registerId: string) {
  requireSeller(auth);
  const device = await withTenantTransaction(auth.tenantId, (tx) => findActiveDevice(tx, registerId));
  if (!device) return { hasDevice: false, problem: null };
  try {
    await fiscalProvider().status(device.serialNo);
    return { hasDevice: true, problem: null };
  } catch (error) {
    return { hasDevice: true, problem: error instanceof AppError ? error.message : 'Yazar kasaya ulaşılamadı.' };
  }
}

export async function invoicePdf(auth: AuthContext, saleId: string) {
  const invoice = await withTenantTransaction(auth.tenantId, (tx) => tx.eInvoice.findFirst({ where: { saleId } }));
  if (!invoice || invoice.status === 'PENDING') throw new AppError('Bu satışın kesilmiş faturası yok.', 404);
  // An invoice stays with the integrator that issued it, even after the setting changes.
  const integrator = einvoiceProvider();
  if (integrator.name !== invoice.provider) {
    throw new AppError(`Bu fatura ${invoice.provider} üzerinden kesildi; PDF'i oradaki hesaptan alın.`, 409);
  }
  return { pdf: await integrator.pdf(invoice.id), name: invoice.number ?? invoice.id };
}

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
import { executeStockMovement } from '@/lib/services/ledger-service';
import { earnPointsInTx } from '@/lib/services/loyalty-service';
import { fiscalProvider } from '@/lib/fiscal';
import type { CardPayment, FiscalSaleRequest } from '@/lib/fiscal/types';

/** Longer than token, status, start and finalize together can take; after this a sender is presumed dead. */
const STALE_SENDING_MS = 10 * 60 * 1000;

const CARD_TYPES: PaymentType[] = [PaymentType.CREDIT_CARD, PaymentType.DEBIT_CARD];
const round = (n: number) => Math.round(n * 100) / 100;
const differs = (a: number, b: number) => Math.abs(a - b) > 0.005;

type Tx = Prisma.TransactionClient;

export function findActiveDevice(tx: Tx, registerId: string) {
  return tx.fiscalDevice.findFirst({ where: { registerId, isActive: true } });
}

/** Refuses, before stock moves, a sale the register's device could not put on one receipt. */
export async function assertSellableOnDevice(
  tx: Tx,
  registerId: string,
  payments: Array<{ paymentType: PaymentType }>,
  vatRates: number[]
) {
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
  if (payments.some((p) => p.paymentType !== PaymentType.CASH && !CARD_TYPES.includes(p.paymentType))) {
    throw new AppError('Yazar kasalı kasada yalnız nakit ve kart ödemesi fişe yazılabilir.');
  }
  if (payments.filter((p) => CARD_TYPES.includes(p.paymentType)).length > 1) {
    throw new AppError('Yazar kasalı kasada bir satışta tek kart ödemesi alınabilir.');
  }
  if (vatRates.some((rate) => !Number.isInteger(rate))) {
    throw new AppError('Yazar kasa yalnız tam sayı KDV oranı kabul eder. Ürünün KDV oranını düzeltin.');
  }
}

async function loadSale(tx: Tx, saleId: string) {
  const sale = await tx.sale.findFirst({
    where: { id: saleId },
    include: {
      items: true,
      payments: true,
      fiscalDocument: true,
      fiscalJobs: { where: { kind: 'SALE' }, include: { device: true } },
    },
  });
  if (!sale) throw new AppError('Satış kaydı bulunamadı.', 404);
  return sale;
}

type LoadedSale = Awaited<ReturnType<typeof loadSale>>;

function receiptRequest(sale: LoadedSale): FiscalSaleRequest {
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
      type: p.paymentType === PaymentType.CASH ? 'CASH' : 'CARD',
      amount: Number(p.amount),
    })),
  };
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

function setJob(auth: AuthContext, jobId: string, status: FiscalJobStatus, message: string | null, documentId?: string | null) {
  return withTenantTransaction(auth.tenantId, (tx) =>
    tx.fiscalJob.update({
      where: { id: jobId },
      data: { status, lastError: message, ...(documentId !== undefined ? { documentId } : {}) },
    })
  );
}

interface Printed {
  receiptNo: string;
  total: number;
  vatTotal: number | null;
  cardPayment?: CardPayment;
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
        cardPayment: printed.cardPayment ? { ...printed.cardPayment } : Prisma.JsonNull,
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
        details: { saleNumber: sale.saleNumber, receiptNo: printed.receiptNo },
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
    let documentId = job.documentId;

    if (documentId) {
      const state = await provider.status(serial);
      if (state.activeDocumentId !== documentId) {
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
      if (!started.ok) {
        await setJob(auth, job.id, 'FAILED', `Yazar kasada belge açılamadı: ${started.message}`, null);
        return getFiscalState(auth, saleId);
      }
      documentId = started.documentId;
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
      await setJob(auth, job.id, 'PAID', `Kart çekildi, fiş basılamadı: ${result.message}. Kağıdı ya da pili kontrol edip yeniden deneyin.`);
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

  await withTenantTransaction(auth.tenantId, async (tx) => {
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
    await completeWithReceipt(auth, saleId, job.id, {
      receiptNo: normalized,
      total: Number(sale.finalAmount),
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
    const state = await fiscalProvider().status(job.device.serialNo).catch(() => null);
    if (state?.documentOutcome(job.documentId) === 'completed') {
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

/** Voids or refunds the card payment on the register. An unanswered request is never sent again. */
export async function sendCardRefund(auth: AuthContext, returnId: string) {
  requireReturner(auth);
  const job = await loadRefund(auth, returnId);
  if (!job) return null;
  const provider = fiscalProvider();
  if (await claim(auth, job, ['PENDING', 'FAILED'])) {
    const document = job.sale.fiscalDocument!;
    const card = (document.cardPayment ?? {}) as CardPayment;
    const amount = Number(job.amount);
    const dayClosed = await withTenantTransaction(auth.tenantId, (tx) =>
      tx.fiscalZReport.findFirst({ where: { deviceId: job.deviceId, zNo: document.zNo } })
    );

    // A void undoes the whole payment before day end; anything else is a refund.
    let result =
      !dayClosed && !differs(amount, Number(document.cardTotal)) && card.transactionId !== undefined
        ? await provider.voidCardPayment(job.device.serialNo, card.transactionId)
        : null;
    if (!result || result.kind === 'rejected') {
      if (card.bankId !== undefined && card.bankReferenceNo) {
        result = await provider.refundCard(job.device.serialNo, amount, card.bankId, card.bankReferenceNo);
      } else {
        result ??= { kind: 'rejected', message: 'Ödemenin banka referansı kayıtlı değil; iadeyi yazar kasadan yapın.' };
      }
    }

    if (result.kind === 'done') await setJob(auth, job.id, 'DONE', null);
    else if (result.kind === 'rejected') await setJob(auth, job.id, 'FAILED', `Kart iadesi yapılamadı: ${result.message}`);
    else {
      await setJob(auth, job.id, 'UNKNOWN', `Kart iadesinin sonucu bilinmiyor (${result.message}). Yazar kasadan kontrol edin; yeniden gönderilmez.`);
    }
  }
  const after = await loadRefund(auth, returnId);
  return { returnId, status: after!.status, amount: Number(after!.amount), message: after!.lastError };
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
  return withTenantTransaction(auth.tenantId, (tx) =>
    tx.cashRegister.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        fiscalDevice: {
          select: {
            id: true,
            serialNo: true,
            isActive: true,
            zReports: { orderBy: { createdAt: 'desc' }, take: 10 },
          },
        },
      },
      orderBy: { code: 'asc' },
    })
  );
}

export async function saveDevice(auth: AuthContext, input: { registerId: string; serialNo: string; isActive: boolean }) {
  requireDeviceManager(auth);
  const serialNo = String(input.serialNo ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6,20}$/.test(serialNo)) throw new AppError('Cihazın mali sicil numarasını girin (ör. FU00001234).');

  return withTenantTransaction(auth.tenantId, async (tx) => {
    const register = await tx.cashRegister.findFirst({ where: { id: input.registerId }, include: { fiscalDevice: true } });
    if (!register) throw new AppError('Kasa bulunamadı.', 404);
    const previous = register.fiscalDevice;
    if (previous) {
      const open = await tx.sale.count({ where: { registerId: register.id, status: SaleStatus.AWAITING_FISCAL } });
      if (open) throw new AppError('Bu kasada fiş bekleyen satış varken cihaz değiştirilemez.', 409);
    }
    const device = await tx.fiscalDevice.upsert({
      where: { registerId: register.id },
      create: { tenantId: auth.tenantId, registerId: register.id, serialNo, isActive: !!input.isActive },
      update: { serialNo, isActive: !!input.isActive },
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

  let z: ManualZ & { receiptCount?: number };
  if (manual) {
    z = manual;
    if (![z.zNo, z.total, z.cash, z.card].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) || !Number.isInteger(z.zNo)) {
      throw new AppError('Z numarası ve toplamlar sayı olmalıdır.');
    }
  } else {
    z = await fiscalProvider().takeZReport(device.serialNo);
  }

  return withTenantTransaction(auth.tenantId, async (tx) => {
    if (await tx.fiscalZReport.findFirst({ where: { deviceId, zNo: z.zNo } })) {
      throw new AppError(`${z.zNo} numaralı Z raporu zaten kayıtlı.`, 409);
    }
    const sum = await tx.fiscalDocument.aggregate({
      where: { deviceId, zNo: z.zNo },
      _count: true,
      _sum: { total: true, cashTotal: true, cardTotal: true },
    });
    const own = {
      receiptCount: sum._count,
      total: Number(sum._sum.total ?? 0),
      cash: Number(sum._sum.cashTotal ?? 0),
      card: Number(sum._sum.cardTotal ?? 0),
    };
    const labels = { receiptCount: 'Fiş sayısı', total: 'Satış toplamı', cash: 'Nakit', card: 'Kart' } as const;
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
          message: differences.map((d) => `${d.field}: yazar kasa ${d.device}, depostok ${d.own}`).join('; '),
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

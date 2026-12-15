import { Prisma, InvoiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getNextDocumentNumber } from './sequence-service';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';
import { INVOICE_STATUS_LABELS } from '@/lib/status-labels';

export interface CreateInvoiceItemInput {
  purchaseOrderItemId?: string;
  goodsReceiptItemId?: string;
  variantId: string;
  supplierSku?: string;
  description?: string;
  invoicedQuantity: number;
  unitPrice: number;
  discountAmount?: number;
  vatRate?: number;
}

export interface CreateInvoiceInput {
  supplierInvoiceNumber: string;
  supplierId: string;
  purchaseOrderId?: string;
  goodsReceiptId?: string;
  invoiceDate: string | Date;
  currency?: string;
  notes?: string;
  replacesInvoiceId?: string;
  items: CreateInvoiceItemInput[];
}

export interface UpdateInvoiceInput {
  supplierInvoiceNumber: string;
  invoiceDate: string | Date;
  items: Array<{ id: string; invoicedQuantity: number; unitPrice: number; discountAmount: number; vatRate: number }>;
}

export interface MatchingPolicy {
  quantityTolerance: number; // default 0
  unitPriceTolerance: number; // default 0.01
  totalAmountTolerance: number; // default 1.00
  vatAmountTolerance: number; // default 0.01
}

export const DEFAULT_MATCHING_POLICY: MatchingPolicy = {
  quantityTolerance: 0,
  unitPriceTolerance: 0.01,
  totalAmountTolerance: 1.00,
  vatAmountTolerance: 0.01,
};

// The outcomes a person settles by approving or rejecting.
export const MISMATCH_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.QUANTITY_MISMATCH,
  InvoiceStatus.PRICE_MISMATCH,
  InvoiceStatus.TAX_MISMATCH,
  InvoiceStatus.MULTIPLE_MISMATCH,
];

// The outcomes that can still be corrected or cancelled; every other one is final.
export const OPEN_STATUSES: InvoiceStatus[] = [InvoiceStatus.MANUAL_REVIEW, ...MISMATCH_STATUSES];

// An invoice in one of these no longer bills its goods receipt, so another may take its place.
export const REPLACEABLE_STATUSES: InvoiceStatus[] = [InvoiceStatus.REJECTED, InvoiceStatus.CANCELLED];

// Matching, correcting, cancelling and deciding all read the invoice's status and then write on the strength of it, so they take
// turns on one invoice; the second one sees what the first committed.
function lockInvoice(tx: Prisma.TransactionClient, invoiceId: string) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${invoiceId}`}))`;
}

// Rounds the way PostgreSQL stores a value into a DECIMAL(12,2) column: to cents, ties away from zero.
function toCents(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

type InvoiceLineAmounts = Pick<CreateInvoiceItemInput, 'invoicedQuantity' | 'unitPrice' | 'discountAmount' | 'vatRate'>;

function priceLine(line: InvoiceLineAmounts) {
  if (line.invoicedQuantity <= 0) {
    throw new AppError('Fatura kalemi miktarı pozitif bir sayı olmalıdır.');
  }
  const unitPrice = new Prisma.Decimal(line.unitPrice);
  const discountAmount = new Prisma.Decimal(line.discountAmount || 0);
  const vatRate = new Prisma.Decimal(line.vatRate ?? 20);

  const lineBeforeVat = unitPrice.mul(line.invoicedQuantity).sub(discountAmount);
  const vatAmount = lineBeforeVat.mul(vatRate).div(100);
  const lineTotal = lineBeforeVat.add(vatAmount);

  return { invoicedQuantity: line.invoicedQuantity, unitPrice, discountAmount, vatRate, vatAmount, lineTotal };
}

// Header totals are the sum of the lines given, rounded once by the database. A new invoice gives unrounded
// lines; a correction gives untouched lines as stored, already rounded to the cent, so its header can differ by a
// cent from pricing every line afresh.
function invoiceTotals(lines: Array<{ vatAmount: Prisma.Decimal; lineTotal: Prisma.Decimal }>) {
  const vatAmount = lines.reduce((sum, l) => sum.add(l.vatAmount), new Prisma.Decimal(0));
  const totalAmount = lines.reduce((sum, l) => sum.add(l.lineTotal), new Prisma.Decimal(0));
  return { subtotal: totalAmount.sub(vatAmount), vatAmount, totalAmount };
}

async function assertNumberFree(
  tx: Prisma.TransactionClient,
  tenantId: string,
  supplierId: string,
  supplierInvoiceNumber: string,
  exceptId?: string
) {
  const existing = await tx.invoiceRecord.findFirst({
    where: {
      tenantId,
      supplierId,
      supplierInvoiceNumber,
      status: { not: InvoiceStatus.CANCELLED },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  if (existing) {
    throw new AppError(`Aynı tedarikçi için '${supplierInvoiceNumber}' numaralı fatura kaydı zaten mevcut.`);
  }
}

async function assertReplaceable(tx: Prisma.TransactionClient, tenantId: string, input: CreateInvoiceInput) {
  const id = input.replacesInvoiceId!;
  await lockInvoice(tx, id);
  const replaced = await tx.invoiceRecord.findFirst({
    where: { id, tenantId },
    include: { replacedBy: { where: { status: { notIn: REPLACEABLE_STATUSES } }, select: { id: true } } },
  });
  if (!replaced || !replaced.goodsReceiptId || replaced.goodsReceiptId !== input.goodsReceiptId) {
    throw new AppError('Yerine geçilecek fatura bu mal kabule ait değil.');
  }
  if (!REPLACEABLE_STATUSES.includes(replaced.status)) {
    throw new AppError('Yalnızca reddedilmiş veya iptal edilmiş faturanın yerine yeni fatura girilebilir.', 409);
  }
  if (replaced.replacedBy.length > 0) {
    throw new AppError('Bu faturanın yerine geçen bir fatura zaten var.', 409);
  }
}

/** Every id the new invoice stores is this tenant's, and each line names a line of the invoice's own order and receipt. */
async function assertOwnReferences(tx: Prisma.TransactionClient, tenantId: string, input: CreateInvoiceInput) {
  await requireTenantRows(tx, tenantId, 'supplier', input.supplierId);
  await requireTenantRows(tx, tenantId, 'productVariant', input.items.map((i) => i.variantId));

  const order = input.purchaseOrderId
    ? await tx.purchaseOrder.findFirst({ where: { id: input.purchaseOrderId, tenantId }, select: { items: { select: { id: true } } } })
    : null;
  if (input.purchaseOrderId && !order) throw new AppError('Satın alma siparişi bulunamadı.', 404);
  const receipt = input.goodsReceiptId
    ? await tx.goodsReceipt.findFirst({ where: { id: input.goodsReceiptId, tenantId }, select: { items: { select: { id: true } } } })
    : null;
  if (input.goodsReceiptId && !receipt) throw new AppError('Mal kabul kaydı bulunamadı.', 404);

  const orderLines = new Set(order?.items.map((line) => line.id));
  const receiptLines = new Set(receipt?.items.map((line) => line.id));
  const stray = input.items.some(
    (i) =>
      (i.purchaseOrderItemId && !orderLines.has(i.purchaseOrderItemId)) ||
      (i.goodsReceiptItemId && !receiptLines.has(i.goodsReceiptItemId))
  );
  if (stray) throw new AppError('Fatura kalemi bu faturanın siparişine ya da mal kabulüne ait değil.', 404);
}

export async function createInvoiceRecord(
  tenantId: string,
  userId: string,
  input: CreateInvoiceInput
) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Tedarikçi faturası en az 1 kalem ürün içermelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    await assertNumberFree(tx, tenantId, input.supplierId, input.supplierInvoiceNumber);
    if (input.replacesInvoiceId) await assertReplaceable(tx, tenantId, input);
    await assertOwnReferences(tx, tenantId, input);

    const preparedItems = input.items.map((item) => ({
      tenantId,
      purchaseOrderItemId: item.purchaseOrderItemId,
      goodsReceiptItemId: item.goodsReceiptItemId,
      variantId: item.variantId,
      supplierSku: item.supplierSku,
      description: item.description,
      ...priceLine(item),
    }));

    const invoice = await tx.invoiceRecord.create({
      data: {
        tenantId,
        supplierInvoiceNumber: input.supplierInvoiceNumber,
        supplierId: input.supplierId,
        purchaseOrderId: input.purchaseOrderId,
        goodsReceiptId: input.goodsReceiptId,
        invoiceDate: new Date(input.invoiceDate),
        currency: input.currency || 'TRY',
        ...invoiceTotals(preparedItems),
        replacesInvoiceId: input.replacesInvoiceId,
        status: InvoiceStatus.MANUAL_REVIEW,
        createdById: userId,
        notes: input.notes,
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: true,
      },
    });

    return invoice;
  });
}

export async function matchSupplierInvoice(
  tenantId: string,
  userId: string,
  invoiceId: string,
  policy: MatchingPolicy = DEFAULT_MATCHING_POLICY
) {
  return await prisma.$transaction(async (tx) => {
    await lockInvoice(tx, invoiceId);
    const result = await matchLocked(tx, tenantId, userId, invoiceId, policy);

    await createAuditLog({
      tenantId,
      userId,
      action: 'INVOICE_MATCH_MANAGE',
      entity: 'InvoiceRecord',
      entityId: invoiceId,
      details: { supplierInvoiceNumber: result.invoice.supplierInvoiceNumber, status: result.invoice.status },
    });

    return result;
  });
}

/** The match itself, for a caller that already holds the invoice's lock in `tx`. */
async function matchLocked(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
  invoiceId: string,
  policy: MatchingPolicy
) {
  const invoice = await tx.invoiceRecord.findFirst({
    where: { id: invoiceId, tenantId },
    include: {
      items: {
        include: {
          purchaseOrderItem: true,
          goodsReceiptItem: { include: { purchaseOrderItem: true } },
        },
      },
      purchaseOrder: {
        include: { items: true },
      },
      goodsReceipt: {
        include: { items: true },
      },
      snapshot: { select: { status: true } },
    },
  });

  if (!invoice) {
    throw new AppError('Fatura kaydı bulunamadı.');
  }

  // MATCHED, approved, rejected and cancelled results are final: the database refuses to change them, so the request is
  // turned down here with a message the person can act on instead of failing inside the transaction.
  if (invoice.status === InvoiceStatus.APPROVED) {
    throw new AppError('Onaylanmış bir fatura yeniden eşleştirilemez; eşleştirme sonucu korunur.', 409);
  }
  if (invoice.status === InvoiceStatus.REJECTED) {
    throw new AppError('Reddedilmiş bir fatura yeniden eşleştirilemez; eşleştirme sonucu korunur.', 409);
  }
  if (invoice.status === InvoiceStatus.CANCELLED) {
    throw new AppError('İptal edilmiş bir fatura yeniden eşleştirilemez.', 409);
  }
  if (invoice.snapshot?.status === InvoiceStatus.MATCHED) {
    throw new AppError('Eşleşmiş bir fatura yeniden eşleştirilemez; eşleştirme sonucu korunur.', 409);
  }

  let hasQtyMismatch = false;
  let hasPriceMismatch = false;
  let hasTaxMismatch = false;

  let totalQtyDiff = 0;
  let totalPriceDiff = new Prisma.Decimal(0);
  let vatRateDiffSum = new Prisma.Decimal(0);
  let grossDiffSum = new Prisma.Decimal(0);
  let netPriceTotalDiff = new Prisma.Decimal(0);

  const itemAnalysis: Array<{
    invoiceItemId: string;
    variantId: string;
    invoicedQty: number;
    expectedQty: number;
    qtyDiff: number;
    invoicedPrice: number;
    expectedPrice: number;
    priceDiff: number;
    invoicedDiscount: number;
    expectedDiscount: number;
    agreedDiscount: number;
    netPriceDiff: number;
    invoicedVatRate: number;
    expectedVatRate: number;
    vatDiff: number;
    invoicedLineTotal: number;
    expectedLineTotal: number;
    lineTotalDiff: number;
  }> = [];

  for (const invItem of invoice.items) {
    const poItem = invItem.purchaseOrderItem;
    const grItem = invItem.goodsReceiptItem;

    // Expected Qty: if linked to GoodsReceiptItem, use acceptedQuantity; else PO orderedQuantity
    const expectedQty = grItem
      ? grItem.acceptedQuantity + grItem.damagedAcceptedQuantity
      : poItem
      ? poItem.orderedQuantity
      : invItem.invoicedQuantity;

    // Expected Price: from PO item or GoodsReceiptItem snapshot
    const expectedUnitPrice = poItem
      ? poItem.unitCost
      : grItem
      ? grItem.unitCostSnapshot
      : invItem.unitPrice;
    const expectedPrice = Number(expectedUnitPrice);

    // Only an order line records the agreed VAT rate and net amount; a receipt line reaches them through its order line.
    const orderLine = poItem ?? grItem?.purchaseOrderItem ?? null;
    const expectedVatRate = orderLine ? orderLine.vatRate : invItem.vatRate;

    // Net amounts come from the stored line amounts, not from unit price x quantity: the price columns keep
    // only cents, while line VAT and totals were computed from the price as entered, which may hold
    // fractions of a cent.
    const invoicedNet = invItem.lineTotal.sub(invItem.vatAmount);
    // The order line's net amount, discount included, covers its whole ordered quantity, so it is scaled to the quantity at hand.
    const expectedNetFor = (quantity: number): Prisma.Decimal => {
      if (orderLine && orderLine.orderedQuantity > 0) {
        return orderLine.lineTotal.sub(orderLine.vatAmount).mul(quantity).div(orderLine.orderedQuantity);
      }
      if (grItem) {
        return grItem.unitCostSnapshot.mul(quantity).sub(invItem.discountAmount);
      }
      return invoicedNet.mul(quantity).div(invItem.invoicedQuantity);
    };

    // The order line's discount covers its whole ordered quantity, so it is scaled like expectedNet: to the
    // expected quantity it agrees with the expected line total, to the invoiced one with netPriceDiff.
    // Without an order line there is no agreed discount and expectedNet takes the invoice's own.
    const discountFor = (quantity: number): Prisma.Decimal =>
      orderLine && orderLine.orderedQuantity > 0
        ? toCents(orderLine.discountAmount.mul(quantity).div(orderLine.orderedQuantity))
        : invItem.discountAmount;

    const qtyDiff = invItem.invoicedQuantity - expectedQty;
    const priceDiff = Number(invItem.unitPrice) - expectedPrice;

    if (Math.abs(qtyDiff) > policy.quantityTolerance) {
      hasQtyMismatch = true;
    }

    if (Math.abs(priceDiff) > policy.unitPriceTolerance) {
      hasPriceMismatch = true;
    }

    // The VAT check applies the agreed rate to the line's own net amount, so a quantity or price difference
    // is not counted a second time as a VAT difference: only a wrong rate or a miscalculated VAT amount moves it.
    const vatDiff = invItem.vatAmount.sub(toCents(invoicedNet.mul(expectedVatRate).div(100)));
    if (vatDiff.abs().greaterThan(policy.vatAmountTolerance)) {
      hasTaxMismatch = true;
    }

    const invoicedGross = invoicedNet.add(invoicedNet.mul(invItem.vatRate).div(100));
    const expectedNet = expectedNetFor(expectedQty);
    const expectedGross = expectedNet.add(expectedNet.mul(expectedVatRate).div(100));
    // Priced at the invoiced quantity, so a quantity difference stays out of the net price difference.
    const netPriceDiff = invoicedNet.sub(expectedNetFor(invItem.invoicedQuantity));

    totalQtyDiff += qtyDiff;
    totalPriceDiff = totalPriceDiff.add(priceDiff);
    vatRateDiffSum = vatRateDiffSum.add(invoicedNet.mul(invItem.vatRate.sub(expectedVatRate)).div(100));
    grossDiffSum = grossDiffSum.add(invoicedGross.sub(expectedGross));
    netPriceTotalDiff = netPriceTotalDiff.add(netPriceDiff.add(netPriceDiff.mul(expectedVatRate).div(100)));

    itemAnalysis.push({
      invoiceItemId: invItem.id,
      variantId: invItem.variantId,
      invoicedQty: invItem.invoicedQuantity,
      expectedQty,
      qtyDiff,
      invoicedPrice: Number(invItem.unitPrice),
      expectedPrice,
      priceDiff,
      invoicedDiscount: Number(invItem.discountAmount),
      expectedDiscount: Number(discountFor(expectedQty)),
      agreedDiscount: Number(discountFor(invItem.invoicedQuantity)),
      netPriceDiff: Number(toCents(netPriceDiff)),
      invoicedVatRate: Number(invItem.vatRate),
      expectedVatRate: Number(expectedVatRate),
      vatDiff: Number(vatDiff),
      invoicedLineTotal: Number(invItem.lineTotal),
      expectedLineTotal: Number(toCents(expectedGross)),
      lineTotalDiff: Number(toCents(invoicedGross.sub(expectedGross))),
    });
  }

  // Both differences are rebuilt from line net amounts and VAT rates, summed unrounded and rounded once.
  // Stored VAT amounts and invoice headers each carry a rounded cent that would add up over many lines to a
  // difference nobody billed; this way an invoice that agrees with its order comes out at exactly zero.
  const vatDifference = toCents(vatRateDiffSum);
  const totalDifference = toCents(grossDiffSum);

  if (vatDifference.abs().greaterThan(policy.vatAmountTolerance)) {
    hasTaxMismatch = true;
  }

  // The share of the total difference that the net price makes at the agreed VAT rate: a discount that
  // differs from the order, or unit price differences under their own tolerance that add up over the
  // quantity. Quantity and VAT differences are left to their own tolerances.
  if (netPriceTotalDiff.abs().greaterThan(policy.totalAmountTolerance)) {
    hasPriceMismatch = true;
  }

  const mismatches: InvoiceStatus[] = [];
  if (hasQtyMismatch) mismatches.push(InvoiceStatus.QUANTITY_MISMATCH);
  if (hasPriceMismatch) mismatches.push(InvoiceStatus.PRICE_MISMATCH);
  if (hasTaxMismatch) mismatches.push(InvoiceStatus.TAX_MISMATCH);

  const status: InvoiceStatus =
    mismatches.length === 0
      ? InvoiceStatus.MATCHED
      : mismatches.length === 1
      ? mismatches[0]
      : InvoiceStatus.MULTIPLE_MISMATCH;

  // Update invoice record status
  const updatedInvoice = await tx.invoiceRecord.update({
    where: { id: invoice.id },
    data: { status },
  });

  // Create or update MatchResultSnapshot
  const snapshot = await tx.matchResultSnapshot.upsert({
    where: { invoiceId: invoice.id },
    update: {
      matchedAt: new Date(),
      matchedById: userId,
      status,
      quantityDifference: totalQtyDiff,
      priceDifference: totalPriceDiff,
      vatDifference,
      totalDifference,
      details: JSON.parse(JSON.stringify(itemAnalysis)),
      policySnapshot: JSON.parse(JSON.stringify(policy)),
    },
    create: {
      tenantId,
      invoiceId: invoice.id,
      matchedById: userId,
      status,
      quantityDifference: totalQtyDiff,
      priceDifference: totalPriceDiff,
      vatDifference,
      totalDifference,
      details: JSON.parse(JSON.stringify(itemAnalysis)),
      policySnapshot: JSON.parse(JSON.stringify(policy)),
    },
  });

  return { invoice: updatedInvoice, snapshot };
}

/** Settles an invoice that came out with differences; the match record stays as the evidence it was decided on. */
export async function decideInvoiceDifference(
  tenantId: string,
  userId: string,
  invoiceId: string,
  decision: 'APPROVED' | 'REJECTED',
  reason: string,
  seenMatchedAt?: string
) {
  const trimmed = reason.trim();
  if (!trimmed) throw new AppError('Gerekçe zorunludur.');

  return await prisma.$transaction(async (tx) => {
    await lockInvoice(tx, invoiceId);
    const invoice = await tx.invoiceRecord.findFirst({
      where: { id: invoiceId, tenantId },
      include: { snapshot: { select: { matchedAt: true } } },
    });
    if (!invoice) throw new AppError('Fatura kaydı bulunamadı.', 404);
    if (!MISMATCH_STATUSES.includes(invoice.status)) {
      throw new AppError(
        `Yalnızca fark çıkmış fatura onaylanabilir veya reddedilebilir. (Mevcut: ${INVOICE_STATUS_LABELS[invoice.status]})`,
        409
      );
    }
    // A correction re-matches the invoice; a decision must not land on values its maker never saw.
    if (seenMatchedAt && invoice.snapshot?.matchedAt.getTime() !== new Date(seenMatchedAt).getTime()) {
      throw new AppError('Fatura siz bakarken değişti. Sayfayı yenileyip güncel farkı inceleyin.', 409);
    }

    const decided = await tx.invoiceRecord.update({
      where: { id: invoice.id },
      data: { status: decision, decidedById: userId, decidedAt: new Date(), decisionReason: trimmed },
    });
    // Written through tx, unlike createAuditLog: a decision that cannot be recorded must not stand.
    await tx.auditLog.create({
      data: {
        tenantId,
        userId,
        action: decision === 'APPROVED' ? 'INVOICE_APPROVE' : 'INVOICE_REJECT',
        entity: 'InvoiceRecord',
        entityId: invoice.id,
        details: {
          supplierInvoiceNumber: invoice.supplierInvoiceNumber,
          previousStatus: invoice.status,
          status: decision,
          reason: trimmed,
        },
      },
    });
    return decided;
  });
}

/** The invoice a correction or cancellation applies to, locked and still open. */
async function lockOpenInvoice(tx: Prisma.TransactionClient, tenantId: string, invoiceId: string, verb: string) {
  await lockInvoice(tx, invoiceId);
  const invoice = await tx.invoiceRecord.findFirst({
    where: { id: invoiceId, tenantId },
    include: { items: { orderBy: { id: 'asc' } }, snapshot: { select: { status: true } } },
  });
  if (!invoice) throw new AppError('Fatura kaydı bulunamadı.', 404);
  // The snapshot is read too: it is what the database protects once it says MATCHED.
  const final = !OPEN_STATUSES.includes(invoice.status)
    ? invoice.status
    : invoice.snapshot?.status === InvoiceStatus.MATCHED
    ? invoice.snapshot.status
    : null;
  if (final) {
    throw new AppError(
      `Yalnızca eşleşmemiş veya fark çıkmış fatura ${verb}. (Mevcut: ${INVOICE_STATUS_LABELS[final]})`,
      409
    );
  }
  return invoice;
}

/** What the audit log keeps of a corrected invoice, before and after. */
function correctedValues(invoice: {
  supplierInvoiceNumber: string;
  invoiceDate: Date;
  status: InvoiceStatus;
  totalAmount: Prisma.Decimal;
  items: Array<{
    id: string;
    invoicedQuantity: number;
    unitPrice: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    vatRate: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
  }>;
}) {
  return {
    supplierInvoiceNumber: invoice.supplierInvoiceNumber,
    invoiceDate: invoice.invoiceDate.toISOString().slice(0, 10),
    status: invoice.status,
    totalAmount: Number(invoice.totalAmount),
    items: invoice.items.map((item) => ({
      id: item.id,
      invoicedQuantity: item.invoicedQuantity,
      unitPrice: Number(item.unitPrice),
      discountAmount: Number(item.discountAmount),
      vatRate: Number(item.vatRate),
      lineTotal: Number(item.lineTotal),
    })),
  };
}

/** Corrects a wrongly entered invoice and matches it again, all or nothing. */
export async function updateInvoiceRecord(
  tenantId: string,
  userId: string,
  invoiceId: string,
  input: UpdateInvoiceInput
) {
  return await prisma.$transaction(async (tx) => {
    const invoice = await lockOpenInvoice(tx, tenantId, invoiceId, 'düzeltilebilir');

    const sent = new Map(input.items.map((item) => [item.id, item]));
    if (input.items.length !== invoice.items.length || !invoice.items.every((item) => sent.has(item.id))) {
      throw new AppError('Düzeltme, faturanın kalemlerinin tamamını içermelidir.');
    }
    await assertNumberFree(tx, tenantId, invoice.supplierId, input.supplierInvoiceNumber, invoice.id);

    let changed = false;
    const lines = [];
    for (const item of invoice.items) {
      const line = sent.get(item.id)!;
      // An untouched line keeps its stored amounts: the price column holds only cents, so pricing it again
      // would move the total of a line first entered with a fraction of a cent.
      if (
        line.invoicedQuantity === item.invoicedQuantity &&
        item.unitPrice.equals(line.unitPrice) &&
        item.discountAmount.equals(line.discountAmount) &&
        item.vatRate.equals(line.vatRate)
      ) {
        lines.push(item);
        continue;
      }
      changed = true;
      const priced = priceLine(line);
      await tx.invoiceItem.update({ where: { id: item.id }, data: priced });
      lines.push(priced);
    }

    await tx.invoiceRecord.update({
      where: { id: invoice.id },
      data: {
        supplierInvoiceNumber: input.supplierInvoiceNumber,
        invoiceDate: new Date(input.invoiceDate),
        ...(changed ? invoiceTotals(lines) : {}),
      },
    });
    const { invoice: matched, snapshot } = await matchLocked(tx, tenantId, userId, invoice.id, DEFAULT_MATCHING_POLICY);

    const after = await tx.invoiceRecord.findUniqueOrThrow({
      where: { id: invoice.id },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    // Written through tx, like a decision: a correction that cannot be recorded must not stand.
    await tx.auditLog.create({
      data: {
        tenantId,
        userId,
        action: 'INVOICE_UPDATE',
        entity: 'InvoiceRecord',
        entityId: invoice.id,
        details: {
          supplierInvoiceNumber: after.supplierInvoiceNumber,
          before: correctedValues(invoice),
          after: correctedValues(after),
        },
      },
    });

    return { invoice: matched, snapshot };
  });
}

/** Withdraws a wrongly entered invoice; its number can then be recorded again. */
export async function cancelInvoiceRecord(tenantId: string, userId: string, invoiceId: string, reason: string) {
  const trimmed = reason.trim();
  if (!trimmed) throw new AppError('Gerekçe zorunludur.');

  return await prisma.$transaction(async (tx) => {
    const invoice = await lockOpenInvoice(tx, tenantId, invoiceId, 'iptal edilebilir');
    const cancelled = await tx.invoiceRecord.update({
      where: { id: invoice.id },
      data: { status: InvoiceStatus.CANCELLED, decidedById: userId, decidedAt: new Date(), decisionReason: trimmed },
    });
    await tx.auditLog.create({
      data: {
        tenantId,
        userId,
        action: 'INVOICE_CANCEL',
        entity: 'InvoiceRecord',
        entityId: invoice.id,
        details: {
          supplierInvoiceNumber: invoice.supplierInvoiceNumber,
          previousStatus: invoice.status,
          status: InvoiceStatus.CANCELLED,
          reason: trimmed,
        },
      },
    });
    return cancelled;
  });
}

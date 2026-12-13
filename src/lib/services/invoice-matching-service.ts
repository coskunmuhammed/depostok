import { Prisma, InvoiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getNextDocumentNumber } from './sequence-service';
import { createAuditLog } from '@/lib/audit';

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
  items: CreateInvoiceItemInput[];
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

// Rounds the way PostgreSQL stores a value into a DECIMAL(12,2) column: to cents, ties away from zero.
function toCents(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export async function createInvoiceRecord(
  tenantId: string,
  userId: string,
  input: CreateInvoiceInput
) {
  if (!input.items || input.items.length === 0) {
    throw new Error('Tedarikçi faturası en az 1 kalem ürün içermelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Uniqueness check for tenant + supplier + supplierInvoiceNumber
    const existing = await tx.invoiceRecord.findFirst({
      where: {
        tenantId,
        supplierId: input.supplierId,
        supplierInvoiceNumber: input.supplierInvoiceNumber,
      },
    });
    if (existing) {
      throw new Error(`Aynı tedarikçi için '${input.supplierInvoiceNumber}' numaralı fatura kaydı zaten mevcut.`);
    }

    let subtotal = new Prisma.Decimal(0);
    let vatAmount = new Prisma.Decimal(0);
    let totalAmount = new Prisma.Decimal(0);

    const preparedItems = input.items.map((item) => {
      if (item.invoicedQuantity <= 0) {
        throw new Error('Fatura kalemi miktarı pozitif bir sayı olmalıdır.');
      }
      const qty = item.invoicedQuantity;
      const price = new Prisma.Decimal(item.unitPrice);
      const discount = new Prisma.Decimal(item.discountAmount || 0);
      const vatRate = new Prisma.Decimal(item.vatRate ?? 20);

      const lineBeforeVat = price.mul(qty).sub(discount);
      const lineVat = lineBeforeVat.mul(vatRate).div(100);
      const lineTotal = lineBeforeVat.add(lineVat);

      subtotal = subtotal.add(lineBeforeVat);
      vatAmount = vatAmount.add(lineVat);
      totalAmount = totalAmount.add(lineTotal);

      return {
        tenantId,
        purchaseOrderItemId: item.purchaseOrderItemId,
        goodsReceiptItemId: item.goodsReceiptItemId,
        variantId: item.variantId,
        supplierSku: item.supplierSku,
        description: item.description,
        invoicedQuantity: qty,
        unitPrice: price,
        discountAmount: discount,
        vatRate,
        vatAmount: lineVat,
        lineTotal,
      };
    });

    const invoice = await tx.invoiceRecord.create({
      data: {
        tenantId,
        supplierInvoiceNumber: input.supplierInvoiceNumber,
        supplierId: input.supplierId,
        purchaseOrderId: input.purchaseOrderId,
        goodsReceiptId: input.goodsReceiptId,
        invoiceDate: new Date(input.invoiceDate),
        currency: input.currency || 'TRY',
        subtotal,
        vatAmount,
        totalAmount,
        status: InvoiceStatus.MANUAL_REVIEW,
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
      },
    });

    if (!invoice) {
      throw new Error('Fatura kaydı bulunamadı.');
    }

    let hasQtyMismatch = false;
    let hasPriceMismatch = false;
    let hasTaxMismatch = false;

    let totalQtyDiff = 0;
    let totalPriceDiff = new Prisma.Decimal(0);
    let expectedVatSum = new Prisma.Decimal(0);
    let expectedTotalSum = new Prisma.Decimal(0);
    let netPriceTotalDiff = new Prisma.Decimal(0);

    const itemAnalysis: Array<{
      variantId: string;
      invoicedQty: number;
      expectedQty: number;
      qtyDiff: number;
      invoicedPrice: number;
      expectedPrice: number;
      priceDiff: number;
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

      // Only an order line records the agreed VAT rate and discount; a receipt line reaches them through its order line.
      const orderLine = poItem ?? grItem?.purchaseOrderItem ?? null;
      const expectedVatRate = orderLine ? orderLine.vatRate : invItem.vatRate;
      // The order line's discount covers its whole ordered quantity, so it is scaled to the quantity at hand.
      const orderDiscountFor = (quantity: number) =>
        orderLine && orderLine.orderedQuantity > 0
          ? orderLine.discountAmount.mul(quantity).div(orderLine.orderedQuantity)
          : invItem.discountAmount;
      const expectedDiscount = orderDiscountFor(expectedQty);

      const qtyDiff = invItem.invoicedQuantity - expectedQty;
      const priceDiff = Number(invItem.unitPrice) - expectedPrice;

      if (Math.abs(qtyDiff) > policy.quantityTolerance) {
        hasQtyMismatch = true;
      }

      if (Math.abs(priceDiff) > policy.unitPriceTolerance) {
        hasPriceMismatch = true;
      }

      // The VAT check applies the agreed rate to the invoice's own taxable base, so a quantity or price
      // difference is not counted a second time as a VAT difference: only a wrong rate or a miscalculated
      // VAT amount moves it.
      const invoicedBase = invItem.unitPrice.mul(invItem.invoicedQuantity).sub(invItem.discountAmount);
      const expectedVat = invoicedBase.mul(expectedVatRate).div(100);
      const vatDiff = invItem.vatAmount.sub(toCents(expectedVat));
      if (vatDiff.abs().greaterThan(policy.vatAmountTolerance)) {
        hasTaxMismatch = true;
      }

      const expectedBase = expectedUnitPrice.mul(expectedQty).sub(expectedDiscount);
      const expectedLineTotal = expectedBase.add(expectedBase.mul(expectedVatRate).div(100));
      const lineTotalDiff = invItem.lineTotal.sub(toCents(expectedLineTotal));

      // Priced at the invoiced quantity, so a quantity difference stays out of the net price difference.
      const netPriceDiff = invoicedBase.sub(
        expectedUnitPrice.mul(invItem.invoicedQuantity).sub(orderDiscountFor(invItem.invoicedQuantity))
      );

      totalQtyDiff += qtyDiff;
      totalPriceDiff = totalPriceDiff.add(priceDiff);
      expectedVatSum = expectedVatSum.add(expectedVat);
      expectedTotalSum = expectedTotalSum.add(expectedLineTotal);
      netPriceTotalDiff = netPriceTotalDiff.add(netPriceDiff.add(netPriceDiff.mul(expectedVatRate).div(100)));

      itemAnalysis.push({
        variantId: invItem.variantId,
        invoicedQty: invItem.invoicedQuantity,
        expectedQty,
        qtyDiff,
        invoicedPrice: Number(invItem.unitPrice),
        expectedPrice,
        priceDiff,
        invoicedVatRate: Number(invItem.vatRate),
        expectedVatRate: Number(expectedVatRate),
        vatDiff: Number(vatDiff),
        invoicedLineTotal: Number(invItem.lineTotal),
        expectedLineTotal: Number(toCents(expectedLineTotal)),
        lineTotalDiff: Number(lineTotalDiff),
      });
    }

    // The invoice header is what the supplier bills. Its expected values are summed unrounded and rounded
    // once, as createInvoiceRecord builds the header, so cents rounded away on single lines do not add up
    // to a false difference.
    const vatDifference = invoice.vatAmount.sub(toCents(expectedVatSum));
    const totalDifference = invoice.totalAmount.sub(toCents(expectedTotalSum));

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

    await createAuditLog({
      tenantId,
      userId,
      action: 'INVOICE_MATCH_MANAGE',
      entity: 'InvoiceRecord',
      entityId: invoice.id,
      details: { supplierInvoiceNumber: invoice.supplierInvoiceNumber, status },
    });

    return { invoice: updatedInvoice, snapshot };
  });
}

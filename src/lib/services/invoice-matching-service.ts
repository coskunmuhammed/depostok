import { Prisma, InvoiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getNextDocumentNumber } from './sequence-service';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';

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

export async function createInvoiceRecord(
  tenantId: string,
  userId: string,
  input: CreateInvoiceInput
) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Tedarikçi faturası en az 1 kalem ürün içermelidir.');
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
      throw new AppError(`Aynı tedarikçi için '${input.supplierInvoiceNumber}' numaralı fatura kaydı zaten mevcut.`);
    }

    let subtotal = new Prisma.Decimal(0);
    let vatAmount = new Prisma.Decimal(0);
    let totalAmount = new Prisma.Decimal(0);

    const preparedItems = input.items.map((item) => {
      if (item.invoicedQuantity <= 0) {
        throw new AppError('Fatura kalemi miktarı pozitif bir sayı olmalıdır.');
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
            goodsReceiptItem: true,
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
      throw new AppError('Fatura kaydı bulunamadı.');
    }

    let hasQtyMismatch = false;
    let hasPriceMismatch = false;
    const hasTaxMismatch = false;

    let totalQtyDiff = 0;
    let totalPriceDiff = new Prisma.Decimal(0);
    const totalVatDiff = new Prisma.Decimal(0);
    const totalTotalDiff = new Prisma.Decimal(0);

    const itemAnalysis: Array<{
      variantId: string;
      invoicedQty: number;
      expectedQty: number;
      qtyDiff: number;
      invoicedPrice: number;
      expectedPrice: number;
      priceDiff: number;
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
      const expectedPrice = poItem
        ? Number(poItem.unitCost)
        : grItem
        ? Number(grItem.unitCostSnapshot)
        : Number(invItem.unitPrice);

      const qtyDiff = invItem.invoicedQuantity - expectedQty;
      const priceDiff = Number(invItem.unitPrice) - expectedPrice;

      if (Math.abs(qtyDiff) > policy.quantityTolerance) {
        hasQtyMismatch = true;
      }

      if (Math.abs(priceDiff) > policy.unitPriceTolerance) {
        hasPriceMismatch = true;
      }

      totalQtyDiff += qtyDiff;
      totalPriceDiff = totalPriceDiff.add(priceDiff);

      itemAnalysis.push({
        variantId: invItem.variantId,
        invoicedQty: invItem.invoicedQuantity,
        expectedQty,
        qtyDiff,
        invoicedPrice: Number(invItem.unitPrice),
        expectedPrice,
        priceDiff,
      });
    }

    // Determine final InvoiceStatus
    let status: InvoiceStatus = InvoiceStatus.MATCHED;
    if (hasQtyMismatch && hasPriceMismatch) {
      status = InvoiceStatus.MULTIPLE_MISMATCH;
    } else if (hasQtyMismatch) {
      status = InvoiceStatus.QUANTITY_MISMATCH;
    } else if (hasPriceMismatch) {
      status = InvoiceStatus.PRICE_MISMATCH;
    }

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
        vatDifference: totalVatDiff,
        totalDifference: totalTotalDiff,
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
        vatDifference: totalVatDiff,
        totalDifference: totalTotalDiff,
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

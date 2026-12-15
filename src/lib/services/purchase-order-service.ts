import { Prisma, PurchaseOrderStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getNextDocumentNumber } from './sequence-service';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';
import { PURCHASE_ORDER_STATUS_LABELS, labelFor } from '@/lib/status-labels';

export interface CreatePOItemInput {
  productId?: string;
  variantId: string;
  orderedQuantity: number;
  unitCost: number;
  discountAmount?: number;
  vatRate?: number;
  supplierSku?: string;
  notes?: string;
}

export interface CreatePOInput {
  supplierId: string;
  warehouseId?: string;
  expectedDeliveryDate?: string | Date;
  notes?: string;
  items: CreatePOItemInput[];
}

export async function createPurchaseOrder(
  tenantId: string,
  userId: string,
  input: CreatePOInput
) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Satın alma siparişi en az 1 kalem ürün içermelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Verify supplier tenant
    const supplier = await tx.supplier.findFirst({
      where: { id: input.supplierId, tenantId },
    });
    if (!supplier) {
      throw new AppError('Geçersiz tedarikçi veya tedarikçi farklı tenanta ait.');
    }

    if (input.warehouseId) {
      const warehouse = await tx.warehouse.findFirst({
        where: { id: input.warehouseId, tenantId },
      });
      if (!warehouse) {
        throw new AppError('Geçersiz depo veya depo farklı tenanta ait.');
      }
    }

    await requireTenantRows(tx, tenantId, 'productVariant', input.items.map((i) => i.variantId));
    await requireTenantRows(tx, tenantId, 'product', input.items.map((i) => i.productId));

    // 2. Generate PO order number
    const orderNumber = await getNextDocumentNumber(tx, tenantId, 'PO');

    // 3. Server-side totals calculation
    let calculatedSubtotal = new Prisma.Decimal(0);
    let calculatedVat = new Prisma.Decimal(0);
    let calculatedTotal = new Prisma.Decimal(0);

    const preparedItems = input.items.map((item) => {
      if (item.orderedQuantity <= 0) {
        throw new AppError('Sipariş miktarı pozitif bir sayı olmalıdır.');
      }
      const qty = item.orderedQuantity;
      const unitCost = new Prisma.Decimal(item.unitCost);
      const discount = new Prisma.Decimal(item.discountAmount || 0);
      const vatRate = new Prisma.Decimal(item.vatRate ?? 20);

      // lineTotalBeforeVat = (unitCost * qty) - discount
      const lineBeforeVat = unitCost.mul(qty).sub(discount);
      const lineVat = lineBeforeVat.mul(vatRate).div(100);
      const lineTotal = lineBeforeVat.add(lineVat);

      calculatedSubtotal = calculatedSubtotal.add(lineBeforeVat);
      calculatedVat = calculatedVat.add(lineVat);
      calculatedTotal = calculatedTotal.add(lineTotal);

      return {
        tenantId,
        productId: item.productId,
        variantId: item.variantId,
        orderedQuantity: qty,
        unitCost,
        discountAmount: discount,
        vatRate,
        vatAmount: lineVat,
        lineTotal,
        supplierSku: item.supplierSku,
        notes: item.notes,
      };
    });

    const po = await tx.purchaseOrder.create({
      data: {
        tenantId,
        orderNumber,
        supplierId: input.supplierId,
        warehouseId: input.warehouseId,
        status: PurchaseOrderStatus.DRAFT,
        expectedDeliveryDate: input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null,
        subtotal: calculatedSubtotal,
        vatAmount: calculatedVat,
        totalAmount: calculatedTotal,
        notes: input.notes,
        createdById: userId,
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: {
          include: {
            variant: {
              include: { product: true },
            },
          },
        },
        supplier: true,
        warehouse: true,
      },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'PURCHASE_ORDER_CREATE',
      entity: 'PurchaseOrder',
      entityId: po.id,
      details: { orderNumber: po.orderNumber, totalAmount: po.totalAmount.toString() },
    });

    return po;
  });
}

export async function approvePurchaseOrder(tenantId: string, userId: string, poId: string) {
  return await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findFirst({
      where: { id: poId, tenantId },
    });

    if (!po) {
      throw new AppError('Satın alma siparişi bulunamadı.');
    }

    if (po.status !== PurchaseOrderStatus.DRAFT && po.status !== PurchaseOrderStatus.PENDING_APPROVAL) {
      throw new AppError(
        `Yalnızca ${PURCHASE_ORDER_STATUS_LABELS.DRAFT} veya ${PURCHASE_ORDER_STATUS_LABELS.PENDING_APPROVAL} durumundaki siparişler onaylanabilir. (Mevcut: ${labelFor(PURCHASE_ORDER_STATUS_LABELS, po.status)})`
      );
    }

    const updated = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: PurchaseOrderStatus.APPROVED,
        approvedById: userId,
        approvedAt: new Date(),
      },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'PURCHASE_ORDER_APPROVE',
      entity: 'PurchaseOrder',
      entityId: po.id,
      details: { orderNumber: po.orderNumber },
    });

    return updated;
  });
}

export async function cancelPurchaseOrder(tenantId: string, userId: string, poId: string, reason?: string) {
  return await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findFirst({
      where: { id: poId, tenantId },
      include: { items: true },
    });

    if (!po) {
      throw new AppError('Satın alma siparişi bulunamadı.');
    }

    if (po.status === PurchaseOrderStatus.CANCELLED) {
      throw new AppError('Sipariş zaten iptal edilmiş.');
    }

    const hasReceivedItems = po.items.some((item) => item.receivedQuantity > 0);
    if (hasReceivedItems) {
      throw new AppError('Teslimat alınmış (kısmi kabul yapılmış) siparişler iptal edilemez. Kapatma veya iade prosedürü uygulayınız.');
    }

    const updated = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: PurchaseOrderStatus.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: reason || 'Kullanıcı tarafından iptal edildi',
      },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'PURCHASE_ORDER_CANCEL',
      entity: 'PurchaseOrder',
      entityId: po.id,
      details: { orderNumber: po.orderNumber, reason },
    });

    return updated;
  });
}

import { Prisma, GoodsReceiptStatus, MovementType, PurchaseOrderStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getNextDocumentNumber } from './sequence-service';
import { executeStockMovement } from './ledger-service';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';
import { GOODS_RECEIPT_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { QUARANTINE_LOCATION_WHERE } from '@/lib/location-kind';

export interface CreateGoodsReceiptItemInput {
  variantId: string;
  purchaseOrderItemId?: string;
  targetLocationId?: string;
  deliveredQuantity: number;
  acceptedQuantity: number;
  damagedAcceptedQuantity?: number;
  rejectedQuantity?: number;
  unitCostSnapshot: number;
  lotNumber?: string;
  notes?: string;
}

export interface CreateGoodsReceiptInput {
  supplierId: string;
  purchaseOrderId?: string;
  warehouseId: string;
  deliveryNoteNumber: string;
  deliveryDate?: string | Date;
  notes?: string;
  items: CreateGoodsReceiptItemInput[];
}

export async function createGoodsReceipt(
  tenantId: string,
  userId: string,
  input: CreateGoodsReceiptInput
) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('İrsaliye mal kabulü en az 1 kalem ürün içermelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Verify uniqueness of supplier + deliveryNoteNumber
    const existing = await tx.goodsReceipt.findFirst({
      where: {
        tenantId,
        supplierId: input.supplierId,
        deliveryNoteNumber: input.deliveryNoteNumber,
      },
    });
    if (existing) {
      throw new AppError(`Aynı tedarikçi için '${input.deliveryNoteNumber}' numaralı irsaliye kaydı zaten mevcut.`);
    }

    // 2. Verify PurchaseOrder if specified
    const orderLineIds = new Set<string>();
    if (input.purchaseOrderId) {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: input.purchaseOrderId, tenantId },
        include: { items: { select: { id: true } } },
      });
      if (!po) {
        throw new AppError('İlişkilendirilen satın alma siparişi bulunamadı.');
      }
      if (po.status === PurchaseOrderStatus.CANCELLED) {
        throw new AppError('İptal edilmiş satın alma siparişinden mal kabul yapılamaz.');
      }
      po.items.forEach((line) => orderLineIds.add(line.id));
    }
    // Completion adds the received quantity to the order line, so a line must be one of this receipt's own order.
    if (input.items.some((i) => i.purchaseOrderItemId && !orderLineIds.has(i.purchaseOrderItemId))) {
      throw new AppError('Sipariş kalemi bulunamadı.', 404);
    }
    await requireTenantRows(tx, tenantId, 'supplier', input.supplierId);
    await requireTenantRows(tx, tenantId, 'warehouse', input.warehouseId);
    await requireTenantRows(tx, tenantId, 'productVariant', input.items.map((i) => i.variantId));
    await requireTenantRows(tx, tenantId, 'location', input.items.map((i) => i.targetLocationId));

    // 3. Generate receipt number GRN-YYYYMMDD-000001
    const receiptNumber = await getNextDocumentNumber(tx, tenantId, 'GRN');

    const preparedItems = input.items.map((item) => {
      const delivered = item.deliveredQuantity;
      const accepted = item.acceptedQuantity;
      const damaged = item.damagedAcceptedQuantity || 0;
      const rejected = item.rejectedQuantity || 0;

      if (delivered < 0 || accepted < 0 || damaged < 0 || rejected < 0) {
        throw new AppError('Miktarlar negatif olamaz.');
      }

      if (delivered !== accepted + damaged + rejected) {
        throw new AppError(`Teslimat miktar dengesizliği: Teslim Edilen (${delivered}) != Kabul (${accepted}) + Hasarlı (${damaged}) + Red (${rejected})`);
      }

      return {
        tenantId,
        variantId: item.variantId,
        purchaseOrderItemId: item.purchaseOrderItemId,
        targetLocationId: item.targetLocationId,
        deliveredQuantity: delivered,
        acceptedQuantity: accepted,
        damagedAcceptedQuantity: damaged,
        rejectedQuantity: rejected,
        unitCostSnapshot: new Prisma.Decimal(item.unitCostSnapshot),
        lotNumber: item.lotNumber,
        notes: item.notes,
      };
    });

    const receipt = await tx.goodsReceipt.create({
      data: {
        tenantId,
        receiptNumber,
        supplierId: input.supplierId,
        purchaseOrderId: input.purchaseOrderId,
        warehouseId: input.warehouseId,
        deliveryNoteNumber: input.deliveryNoteNumber,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : new Date(),
        receivedById: userId,
        status: GoodsReceiptStatus.DRAFT,
        notes: input.notes,
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: {
          include: {
            variant: { include: { product: true } },
          },
        },
        supplier: true,
        warehouse: true,
      },
    });

    return receipt;
  });
}

export interface CompleteGoodsReceiptInput {
  receiptId: string;
  quarantineLocationId?: string;
  hasOverReceivePermission?: boolean;
  idempotencyKey?: string;
}

export async function completeGoodsReceipt(
  tenantId: string,
  userId: string,
  input: CompleteGoodsReceiptInput
) {
  return await prisma.$transaction(async (tx) => {
    // 1. Lock GoodsReceipt DRAFT record
    const receipt = await tx.goodsReceipt.findFirst({
      where: { id: input.receiptId, tenantId },
      include: {
        items: true,
        purchaseOrder: {
          include: {
            items: true,
          },
        },
      },
    });

    if (!receipt) {
      throw new AppError('Mal kabul kaydı bulunamadı.');
    }

    if (receipt.status === GoodsReceiptStatus.COMPLETED) {
      // Idempotency check: if completed already, return
      return receipt;
    }

    if (receipt.status !== GoodsReceiptStatus.DRAFT && receipt.status !== GoodsReceiptStatus.IN_PROGRESS) {
      throw new AppError(
        `Yalnızca ${GOODS_RECEIPT_STATUS_LABELS.DRAFT} veya ${GOODS_RECEIPT_STATUS_LABELS.IN_PROGRESS} durumundaki irsaliyeler tamamlanabilir. (Mevcut: ${labelFor(GOODS_RECEIPT_STATUS_LABELS, receipt.status)})`
      );
    }

    // 2. Deterministic Row Locking on PurchaseOrderItems
    let freshPoItems: any[] = [];
    if (receipt.purchaseOrderId && receipt.purchaseOrder) {
      const poItemIds = receipt.purchaseOrder.items.map((i) => i.id).sort();
      if (poItemIds.length > 0) {
        await tx.$executeRawUnsafe(
          `SELECT id FROM "PurchaseOrderItem" WHERE id IN (${poItemIds.map((id) => `'${id}'`).join(',')}) FOR UPDATE;`
        );
        freshPoItems = await tx.purchaseOrderItem.findMany({
          where: { id: { in: poItemIds } },
        });
      }
    }

    // 3. Over-receive check and remaining quantity calculations
    if (receipt.purchaseOrder) {
      for (const item of receipt.items) {
        if (item.purchaseOrderItemId) {
          const poItem = freshPoItems.find((i) => i.id === item.purchaseOrderItemId) ||
            receipt.purchaseOrder.items.find((i) => i.id === item.purchaseOrderItemId);
          if (poItem) {
            const currentReceived = poItem.receivedQuantity;
            const newlyReceiving = item.acceptedQuantity + item.damagedAcceptedQuantity;
            const remaining = poItem.orderedQuantity - currentReceived;

            if (newlyReceiving > remaining && !input.hasOverReceivePermission) {
              throw new AppError(
                `Fazla teslimat engellendi: Ürün sipariş kalanı (${remaining}) < Kabul Edilen (${newlyReceiving}). Fazla kabul için 'PURCHASE_OVER_RECEIVE' yetkisi gereklidir.`
              );
            }
          }
        }
      }
    }

    // 4. Ledger Movement items setup
    const ledgerItems: Array<{
      variantId: string;
      targetLocationId: string;
      quantity: number;
      unitPrice: number;
    }> = [];

    // Find default location for warehouse if targetLocationId not provided. Sound goods never default to a
    // quarantine shelf.
    const defaultLocation = await tx.location.findFirst({
      where: { warehouseId: receipt.warehouseId, tenantId, isSellable: true, NOT: QUARANTINE_LOCATION_WHERE },
      orderBy: { createdAt: 'asc' },
    });
    // A receipt completed without a chosen quarantine shelf (the handheld, the list) puts damaged goods on the
    // warehouse's own quarantine shelf when it has one.
    const hasDamaged = receipt.items.some((item) => item.damagedAcceptedQuantity > 0);
    const warehouseQuarantine =
      hasDamaged && !input.quarantineLocationId
        ? await tx.location.findFirst({
            where: { warehouseId: receipt.warehouseId, tenantId, ...QUARANTINE_LOCATION_WHERE },
            orderBy: { createdAt: 'asc' },
          })
        : null;

    if (!defaultLocation && !input.quarantineLocationId && !warehouseQuarantine) {
      throw new AppError('Depo için raflı hedef lokasyon bulunamadı.');
    }

    for (const item of receipt.items) {
      const normalQty = item.acceptedQuantity;
      const damagedQty = item.damagedAcceptedQuantity;

      const locId = item.targetLocationId || defaultLocation?.id;
      if (normalQty > 0) {
        if (!locId) {
          throw new AppError('Kabul edilen stok için hedef lokasyon gereklidir.');
        }
        ledgerItems.push({
          variantId: item.variantId,
          targetLocationId: locId,
          quantity: normalQty,
          unitPrice: Number(item.unitCostSnapshot),
        });
      }

      if (damagedQty > 0) {
        const qLocId = input.quarantineLocationId || warehouseQuarantine?.id || locId;
        if (!qLocId) {
          throw new AppError('Hasarlı kabul edilen stok için karantina lokasyonu gereklidir.');
        }
        ledgerItems.push({
          variantId: item.variantId,
          targetLocationId: qLocId,
          quantity: damagedQty,
          unitPrice: Number(item.unitCostSnapshot),
        });
      }
    }

    // 5. Execute MAL_KABUL ledger stock movement
    if (ledgerItems.length > 0) {
      await executeStockMovement(tx, {
        tenantId,
        userId,
        type: MovementType.MAL_KABUL,
        targetWarehouseId: receipt.warehouseId,
        purchaseOrderId: receipt.purchaseOrderId || undefined,
        documentNo: receipt.deliveryNoteNumber,
        notes: `İrsaliye Mal Kabulü #${receipt.receiptNumber}`,
        idempotencyKey: input.idempotencyKey || `GRN-CMP-${receipt.id}`,
        items: ledgerItems,
      });
    }

    // 6. Update PurchaseOrderItem receivedQuantity & PurchaseOrder status
    if (receipt.purchaseOrderId && receipt.purchaseOrder) {
      const allItemsFullyReceived = true;

      for (const item of receipt.items) {
        if (item.purchaseOrderItemId) {
          const addQty = item.acceptedQuantity + item.damagedAcceptedQuantity;
          if (addQty > 0) {
            await tx.purchaseOrderItem.update({
              where: { id: item.purchaseOrderItemId },
              data: {
                receivedQuantity: {
                  increment: addQty,
                },
              },
            });
          }
        }
      }

      // Re-fetch PO items to determine status
      const updatedPoItems = await tx.purchaseOrderItem.findMany({
        where: { purchaseOrderId: receipt.purchaseOrderId },
      });

      const totalOrdered = updatedPoItems.reduce((acc, i) => acc + i.orderedQuantity, 0);
      const totalReceived = updatedPoItems.reduce((acc, i) => acc + i.receivedQuantity, 0);

      const newPoStatus =
        totalReceived >= totalOrdered
          ? PurchaseOrderStatus.FULLY_RECEIVED
          : totalReceived > 0
          ? PurchaseOrderStatus.PARTIALLY_RECEIVED
          : PurchaseOrderStatus.APPROVED;

      await tx.purchaseOrder.update({
        where: { id: receipt.purchaseOrderId },
        data: { status: newPoStatus },
      });
    }

    // 7. Set GoodsReceipt status to COMPLETED
    const completedReceipt = await tx.goodsReceipt.update({
      where: { id: receipt.id },
      data: {
        status: GoodsReceiptStatus.COMPLETED,
        completedAt: new Date(),
        idempotencyKey: input.idempotencyKey || `GRN-CMP-${receipt.id}`,
      },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'STOCK_RECEIVE',
      entity: 'GoodsReceipt',
      entityId: receipt.id,
      details: { receiptNumber: receipt.receiptNumber, deliveryNoteNumber: receipt.deliveryNoteNumber },
    });

    return completedReceipt;
  });
}

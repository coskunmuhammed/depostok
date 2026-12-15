import { Prisma, SupplierReturnStatus, MovementType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getNextDocumentNumber } from './sequence-service';
import { executeStockMovement } from './ledger-service';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';
import { SUPPLIER_RETURN_STATUS_LABELS, labelFor } from '@/lib/status-labels';

export interface CreateSupplierReturnItemInput {
  variantId: string;
  sourceLocationId: string;
  quantity: number;
  unitCostSnapshot: number;
  reason?: string;
}

export interface CreateSupplierReturnInput {
  supplierId: string;
  goodsReceiptId?: string;
  purchaseOrderId?: string;
  warehouseId: string;
  reason: string;
  items: CreateSupplierReturnItemInput[];
}

export async function createSupplierReturn(
  tenantId: string,
  userId: string,
  input: CreateSupplierReturnInput
) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Tedarikçi iadesi en az 1 kalem ürün içermelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Verify supplier
    const supplier = await tx.supplier.findFirst({
      where: { id: input.supplierId, tenantId },
    });
    if (!supplier) {
      throw new AppError('Geçersiz tedarikçi.');
    }
    await requireTenantRows(tx, tenantId, 'goodsReceipt', input.goodsReceiptId);
    await requireTenantRows(tx, tenantId, 'purchaseOrder', input.purchaseOrderId);
    await requireTenantRows(tx, tenantId, 'warehouse', input.warehouseId);
    await requireTenantRows(tx, tenantId, 'productVariant', input.items.map((i) => i.variantId));
    await requireTenantRows(tx, tenantId, 'location', input.items.map((i) => i.sourceLocationId));

    // 2. Generate SRT-YYYYMMDD-000001
    const returnNumber = await getNextDocumentNumber(tx, tenantId, 'SRT');

    const preparedItems = input.items.map((item) => {
      if (item.quantity <= 0) {
        throw new AppError('İade miktarı pozitif integer olmalıdır.');
      }
      if (!item.sourceLocationId) {
        throw new AppError('İade yapılacak kaynak raf lokasyonu zorunludur.');
      }
      return {
        tenantId,
        variantId: item.variantId,
        sourceLocationId: item.sourceLocationId,
        quantity: item.quantity,
        unitCostSnapshot: new Prisma.Decimal(item.unitCostSnapshot),
        reason: item.reason,
      };
    });

    const srt = await tx.supplierReturn.create({
      data: {
        tenantId,
        returnNumber,
        supplierId: input.supplierId,
        goodsReceiptId: input.goodsReceiptId,
        purchaseOrderId: input.purchaseOrderId,
        warehouseId: input.warehouseId,
        reason: input.reason,
        status: SupplierReturnStatus.DRAFT,
        createdById: userId,
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: true,
      },
    });

    return srt;
  });
}

export async function completeSupplierReturn(
  tenantId: string,
  userId: string,
  returnId: string
) {
  return await prisma.$transaction(async (tx) => {
    const srt = await tx.supplierReturn.findFirst({
      where: { id: returnId, tenantId },
      include: { items: true },
    });

    if (!srt) {
      throw new AppError('Tedarikçi iade kaydı bulunamadı.');
    }

    if (srt.status === SupplierReturnStatus.COMPLETED) {
      return srt;
    }

    if (srt.status !== SupplierReturnStatus.DRAFT) {
      throw new AppError(
        `Yalnızca ${SUPPLIER_RETURN_STATUS_LABELS.DRAFT} durumundaki iadeler tamamlanabilir. (Mevcut: ${labelFor(SUPPLIER_RETURN_STATUS_LABELS, srt.status)})`
      );
    }

    // Prepare ledger items for TEDARIKCI_IADE
    const ledgerItems = srt.items.map((item) => {
      if (!item.sourceLocationId) {
        throw new AppError('İade kaleminde kaynak raf lokasyonu eksik.');
      }
      return {
        variantId: item.variantId,
        sourceLocationId: item.sourceLocationId,
        quantity: item.quantity,
        unitPrice: Number(item.unitCostSnapshot),
      };
    });

    // Execute TEDARIKCI_IADE ledger movement
    await executeStockMovement(tx, {
      tenantId,
      userId,
      type: MovementType.TEDARIKCI_IADE,
      sourceWarehouseId: srt.warehouseId,
      purchaseOrderId: srt.purchaseOrderId || undefined,
      documentNo: srt.returnNumber,
      notes: `Tedarikçi İadesi #${srt.returnNumber}: ${srt.reason}`,
      idempotencyKey: `SRT-CMP-${srt.id}`,
      items: ledgerItems,
    });

    const updated = await tx.supplierReturn.update({
      where: { id: srt.id },
      data: {
        status: SupplierReturnStatus.COMPLETED,
        approvedById: userId,
        completedAt: new Date(),
      },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'STOCK_DISPATCH',
      entity: 'SupplierReturn',
      entityId: srt.id,
      details: { returnNumber: srt.returnNumber },
    });

    return updated;
  });
}

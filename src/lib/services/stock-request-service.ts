import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { MovementType } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';
import { STOCK_REQUEST_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { requireTenantRows } from '@/lib/tenant-references';

export interface CreateStockRequestInput {
  sourceBranchId: string;
  requestedFromWarehouseId: string;
  destinationBranchId: string;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  notes?: string;
  items: { variantId: string; requestedQty: number }[];
}

export async function createStockRequest(auth: AuthContext, input: CreateStockRequestInput) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions?.includes('STOCK_REQUEST_CREATE')) {
    throw new AppError('Şubeler arası stok talebi oluşturma yetkiniz bulunmamaktadır (STOCK_REQUEST_CREATE).', 403);
  }

  if (input.items.length === 0) {
    throw new AppError('Talep için en az bir kalem eklenmelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    await requireTenantRows(tx, auth.tenantId, 'branch', [input.sourceBranchId, input.destinationBranchId]);
    await requireTenantRows(tx, auth.tenantId, 'warehouse', input.requestedFromWarehouseId);
    await requireTenantRows(tx, auth.tenantId, 'productVariant', input.items.map((i) => i.variantId));

    const requestNumber = await getNextDocumentNumber(tx, auth.tenantId, 'TRN' as any);

    const stockRequest = await tx.stockRequest.create({
      data: {
        tenantId: auth.tenantId,
        requestNumber,
        sourceBranchId: input.sourceBranchId,
        requestedFromWarehouseId: input.requestedFromWarehouseId,
        destinationBranchId: input.destinationBranchId,
        requestedById: auth.userId,
        status: 'REQUESTED',
        priority: input.priority || 'NORMAL',
        notes: input.notes || null,
        items: {
          create: input.items.map((i) => ({
            variantId: i.variantId,
            requestedQty: i.requestedQty,
          })),
        },
      },
      include: { items: { include: { variant: true } } },
    });

    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'STOCK_REQUEST_CREATE',
        entity: 'StockRequest',
        entityId: stockRequest.id,
        details: { requestNumber, itemCount: input.items.length },
      },
    });

    return stockRequest;
  });
}

/**
 * Approve Stock Request & Generate Standard Draft StockMovement Transfer
 */
export async function approveStockRequest(
  auth: AuthContext,
  requestId: string,
  approvedItems: { itemId: string; approvedQty: number }[]
) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions?.includes('STOCK_REQUEST_APPROVE')) {
    throw new AppError('Stok talebi onaylama yetkiniz bulunmamaktadır (STOCK_REQUEST_APPROVE).', 403);
  }

  return await prisma.$transaction(async (tx) => {
    const stockRequest = await tx.stockRequest.findUnique({
      where: { id: requestId },
      include: { items: true },
    });

    if (!stockRequest || stockRequest.tenantId !== auth.tenantId) {
      throw new AppError('Stok talebi bulunamadı.');
    }

    if (stockRequest.status !== 'REQUESTED') {
      throw new AppError(`Talep onaylanabilir durumda değil (${labelFor(STOCK_REQUEST_STATUS_LABELS, stockRequest.status)}).`);
    }

    // StockRequestItem has no tenantId and no row level security: only this request's own items may change.
    const ownItemIds = new Set(stockRequest.items.map((it) => it.id));
    if (approvedItems.some((i) => !ownItemIds.has(i.itemId))) {
      throw new AppError('Talep kalemi bulunamadı.', 404);
    }
    for (const appItem of approvedItems) {
      await tx.stockRequestItem.updateMany({
        where: { id: appItem.itemId, stockRequestId: stockRequest.id },
        data: { approvedQty: appItem.approvedQty },
      });
    }

    // Fetch source warehouse for source branch
    const sourceWarehouse = await tx.warehouse.findFirst({
      where: { tenantId: auth.tenantId, branchId: stockRequest.sourceBranchId },
    });

    // Generate Standard StockMovement Transfer Draft
    const documentNo = await getNextDocumentNumber(tx, auth.tenantId, 'TRN' as any);
    const transferItems = approvedItems
      .filter((i) => i.approvedQty > 0)
      .map((i) => {
        const itemObj = stockRequest.items.find((it) => it.id === i.itemId);
        return {
          tenantId: auth.tenantId,
          variantId: itemObj!.variantId,
          quantity: i.approvedQty,
        };
      });

    let movement = null;
    if (transferItems.length > 0 && sourceWarehouse) {
      movement = await tx.stockMovement.create({
        data: {
          tenantId: auth.tenantId,
          movementNumber: documentNo,
          documentNo,
          type: MovementType.DEPO_TO_MAGAZA,
          status: 'PENDING',
          sourceWarehouseId: sourceWarehouse.id,
          targetWarehouseId: stockRequest.requestedFromWarehouseId,
          createdById: auth.userId,
          notes: `Stok Talebinden Oluşturulan Transfer (${stockRequest.requestNumber})`,
          items: { create: transferItems },
        },
      });
    }

    const updatedRequest = await tx.stockRequest.update({
      where: { id: requestId },
      data: {
        status: movement ? 'TRANSFER_CREATED' : 'APPROVED',
        approvedById: auth.userId,
      },
      include: { items: true },
    });

    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'STOCK_REQUEST_APPROVE',
        entity: 'StockRequest',
        entityId: requestId,
        details: { requestNumber: stockRequest.requestNumber, transferDocumentNo: documentNo },
      },
    });

    return { updatedRequest, transferMovement: movement };
  });
}

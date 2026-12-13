import { prisma } from '@/lib/prisma';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { MOVEMENT_LABELS } from '@/lib/movement-labels';

export interface ManualStockAdjustmentParams {
  tenantId: string;
  userId: string;
  variantId: string;
  locationId: string;
  adjustmentType: 'MANUAL_INCREASE' | 'MANUAL_DECREASE';
  quantity: number;
  reason: string;
  idempotencyKey?: string;
}

export async function processManualStockAdjustment(params: ManualStockAdjustmentParams) {
  const { tenantId, userId, variantId, locationId, adjustmentType, quantity, reason, idempotencyKey } = params;

  if (!reason || reason.trim().length < 5) {
    throw new AppError('Stok düzeltme işlemi için en az 5 karakterlik açıklama gerekçesi zorunludur.');
  }

  if (quantity <= 0) {
    throw new AppError('Düzeltme miktarı 0 veya negatif olamaz.');
  }

  // Fetch location to get warehouse
  const location = await prisma.location.findFirst({
    where: { id: locationId, tenantId },
  });

  if (!location) {
    throw new AppError('Belirtilen raf lokasyonu bulunamadı.');
  }

  const documentNo = `ADJ-${Date.now()}`;

  // Execute atomic movement through ledger transaction service
  const movement = await executeStockMovement({
    tenantId,
    type: adjustmentType,
    userId,
    documentNo,
    notes: `MANUEL DÜZELTME (${MOVEMENT_LABELS[adjustmentType]}): ${reason}`,
    idempotencyKey: idempotencyKey || `ADJ-KEY-${tenantId}-${locationId}-${variantId}-${Date.now()}`,
    sourceWarehouseId: adjustmentType === 'MANUAL_DECREASE' ? location.warehouseId : undefined,
    targetWarehouseId: adjustmentType === 'MANUAL_INCREASE' ? location.warehouseId : undefined,
    items: [
      {
        variantId,
        sourceLocationId: adjustmentType === 'MANUAL_DECREASE' ? locationId : undefined,
        targetLocationId: adjustmentType === 'MANUAL_INCREASE' ? locationId : undefined,
        quantity,
      },
    ],
  });

  // Log audit
  await createAuditLog({
    tenantId,
    userId,
    action: 'MANUAL_STOCK_ADJUSTMENT',
    entity: 'StockMovement',
    entityId: movement.id,
    details: {
      adjustmentType,
      quantity,
      reason,
      locationId,
      variantId,
      movementNumber: movement.movementNumber,
    },
  });

  return movement;
}

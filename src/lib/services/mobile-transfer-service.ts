import { withTenantTransaction } from '@/lib/prisma';
import { AppError } from '@/lib/errors/app-error';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { resolveShelf, resolveVariant } from '@/lib/services/scan-resolver';
import { transferMovementType } from '@/lib/transfer-type';

export interface ShelfTransferInput {
  tenantId: string;
  userId: string;
  barcode: string;
  quantity: number;
  sourceShelf: string;
  targetShelf: string;
  /** One per transfer the person confirms, so a resent request books it once. */
  idempotencyKey: string;
}

/** Moves stock between two shelves named the way a handheld terminal reads them: a barcode and shelf codes. */
export async function transferBetweenShelves(input: ShelfTransferInput) {
  const { variant, source, target } = await withTenantTransaction(input.tenantId, async (tx) => ({
    variant: await resolveVariant(tx, input.tenantId, input.barcode),
    source: await resolveShelf(tx, input.tenantId, input.sourceShelf),
    target: await resolveShelf(tx, input.tenantId, input.targetShelf),
  }));

  if (source.id === target.id) {
    throw new AppError('Kaynak raf ile hedef raf aynı olamaz.');
  }

  const movement = await executeStockMovement({
    tenantId: input.tenantId,
    userId: input.userId,
    type: transferMovementType(source.warehouse.type, target.warehouse.type),
    sourceWarehouseId: source.warehouseId,
    targetWarehouseId: target.warehouseId,
    notes: `Mobil raf transferi: ${source.code} -> ${target.code}`,
    idempotencyKey: `MOBILE-TRANSFER-${input.idempotencyKey}`,
    items: [
      { variantId: variant.id, sourceLocationId: source.id, targetLocationId: target.id, quantity: input.quantity },
    ],
  });

  return {
    movementNumber: movement.movementNumber,
    type: movement.type,
    productName: variant.product.name,
    variantSku: variant.variantSku,
    color: variant.color,
    size: variant.size,
    quantity: input.quantity,
    sourceShelf: source.code,
    sourceWarehouse: source.warehouse.name,
    targetShelf: target.code,
    targetWarehouse: target.warehouse.name,
  };
}

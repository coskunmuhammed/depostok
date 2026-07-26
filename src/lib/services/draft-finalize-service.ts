import { prisma, withTenantTransaction } from '@/lib/prisma';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { createAuditLog } from '@/lib/audit';
import { LedgerError } from '@/lib/errors/ledger-errors';
import { DraftStatus, DraftType, MovementType, StockMovement } from '@prisma/client';

export interface FinalizeDraftInput {
  tenantId: string;
  userId: string;
  draftId: string;
  targetLocationId?: string;
  sourceLocationId?: string;
}

export async function finalizeOperationDraft(input: FinalizeDraftInput): Promise<StockMovement> {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // 1. Fetch Draft with items & scan events
    const draft = await tx.operationDraft.findFirst({
      where: { id: input.draftId, tenantId: input.tenantId },
      include: {
        items: {
          include: {
            variant: {
              include: { product: true },
            },
          },
        },
        scanEvents: {
          where: { isReversed: false },
        },
      },
    });

    if (!draft) {
      throw new LedgerError('DRAFT_ALREADY_FINALIZED', 'Taslak bulunamadı veya yetkisiz tenant.');
    }

    if (draft.status === DraftStatus.SYNCED || draft.status === DraftStatus.CANCELLED) {
      throw new LedgerError('DRAFT_ALREADY_FINALIZED', 'Bu taslak zaten kesinleştirilmiş veya iptal edilmiş.');
    }

    if (!draft.items || draft.items.length === 0) {
      throw new LedgerError('INVALID_SOURCE_LOCATION', 'Taslak içerisinde kesinleştirilecek ürün kalemi bulunmuyor.');
    }

    // 2. Map DraftType to MovementType
    let movementType: MovementType;
    if (draft.type === DraftType.RECEIPT) {
      movementType = MovementType.MAL_KABUL;
    } else if (draft.type === DraftType.TRANSFER) {
      movementType = MovementType.INTER_LOCATION_TRANSFER;
    } else {
      movementType = MovementType.SAYIM_DUZELTME;
    }

    // 3. Recalculate Server Net Quantities (never trust client totals)
    const itemsMap = new Map<string, { variantId: string; quantity: number; locationId?: string }>();

    for (const item of draft.items) {
      itemsMap.set(item.variantId, {
        variantId: item.variantId,
        quantity: item.quantity,
        locationId: item.locationId || undefined,
      });
    }

    const commandItems = Array.from(itemsMap.values()).map((i) => ({
      variantId: i.variantId,
      sourceLocationId: input.sourceLocationId || i.locationId,
      targetLocationId: input.targetLocationId || i.locationId,
      quantity: i.quantity,
    }));

    // 4. Generate Idempotency Key
    const idempotencyKey = draft.idempotencyKey || `FINALIZE-${draft.id}-${Date.now()}`;

    // 5. Execute Stock Movement via Central Ledger Service
    const movement = await executeStockMovement({
      tenantId: input.tenantId,
      userId: input.userId,
      type: movementType,
      sourceWarehouseId: draft.warehouseId || undefined,
      targetWarehouseId: draft.warehouseId || undefined,
      documentNo: draft.draftNumber,
      notes: `TASLAK KESINLESTIRME: ${draft.draftNumber}`,
      idempotencyKey,
      referenceType: 'OperationDraft',
      referenceId: draft.id,
      items: commandItems,
    });

    // 6. Mark Draft as SYNCED
    await tx.operationDraft.update({
      where: { id: draft.id },
      data: {
        status: DraftStatus.SYNCED,
      },
    });

    // 7. Audit Log
    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'DRAFT_FINALIZE',
      entity: 'OperationDraft',
      entityId: draft.id,
      details: {
        draftNumber: draft.draftNumber,
        movementNumber: movement.movementNumber,
        type: draft.type,
      },
    });

    return movement;
  });
}

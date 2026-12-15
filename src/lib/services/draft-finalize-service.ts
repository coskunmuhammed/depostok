import { prisma, withTenantTransaction } from '@/lib/prisma';
import { executeStockMovement, type StockMovementItemCommand } from '@/lib/services/ledger-service';
import { createAuditLog } from '@/lib/audit';
import { LedgerError } from '@/lib/errors/ledger-errors';
import { AppError } from '@/lib/errors/app-error';
import { DraftStatus, DraftType, MovementType, StockMovement } from '@prisma/client';

export interface FinalizeDraftInput {
  tenantId: string;
  userId: string;
  draftId: string;
  targetLocationId?: string;
  sourceLocationId?: string;
}

/**
 * A goods receipt brings stock in from outside, so its lines only add to a shelf: the one picked when
 * the draft is sent, else the one each piece was scanned on. A draft keeps one row per product and
 * scanned shelf, so rows that land on the same shelf are added up rather than one replacing another.
 */
function receiptLines(
  items: Array<{ variantId: string; quantity: number; locationId: string | null }>,
  input: FinalizeDraftInput
): StockMovementItemCommand[] {
  if (input.sourceLocationId) {
    throw new LedgerError('INVALID_SOURCE_LOCATION', 'Mal kabul taslağında kaynak raf olmaz; ürünler yalnızca hedef rafa eklenir.');
  }
  const lines = new Map<string, StockMovementItemCommand>();
  for (const item of items) {
    const targetLocationId = input.targetLocationId || item.locationId || undefined;
    const key = `${item.variantId}|${targetLocationId ?? ''}`;
    const line = lines.get(key);
    if (line) {
      line.quantity += item.quantity;
    } else {
      lines.set(key, { variantId: item.variantId, targetLocationId, quantity: item.quantity });
    }
  }
  return Array.from(lines.values());
}

/**
 * Lines of a transfer draft. Each row moves from the source shelf picked when the draft is sent, else the
 * shelf it was scanned on, to the picked target shelf, else that same shelf. A draft keeps one row per product and
 * scanned shelf, so rows that end up with the same product, source and target are added up: the ledger then checks
 * the source shelf's stock against everything taken from it, and no row is dropped for sharing a product.
 */
function scannedShelfLines(
  items: Array<{ variantId: string; quantity: number; locationId: string | null }>,
  input: FinalizeDraftInput
): StockMovementItemCommand[] {
  const lines = new Map<string, StockMovementItemCommand>();
  for (const item of items) {
    const sourceLocationId = input.sourceLocationId || item.locationId || undefined;
    const targetLocationId = input.targetLocationId || item.locationId || undefined;
    const key = `${item.variantId}|${sourceLocationId ?? ''}|${targetLocationId ?? ''}`;
    const line = lines.get(key);
    if (line) {
      line.quantity += item.quantity;
    } else {
      lines.set(key, { variantId: item.variantId, sourceLocationId, targetLocationId, quantity: item.quantity });
    }
  }
  return Array.from(lines.values());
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

    // Count scans belong in a count session (recordCountDraft); booked here they made a movement with no shelf.
    if (draft.type === DraftType.COUNT) {
      throw new AppError('Sayım taslağı stok hareketine çevrilmez; sayım oturumuna işlenir.');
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
    let commandItems: StockMovementItemCommand[];
    if (draft.type === DraftType.RECEIPT) {
      commandItems = receiptLines(draft.items, input);
    } else {
      commandItems = scannedShelfLines(draft.items, input);
    }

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

import { withTenantTransaction } from '@/lib/prisma';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { createAuditLog } from '@/lib/audit';
import { LedgerError } from '@/lib/errors/ledger-errors';
import { reversalRefusal } from '@/lib/movement-reversal';
import { MOVEMENT_STATUS_LABELS } from '@/lib/status-labels';
import { MovementStatus, StockMovement } from '@prisma/client';

export interface ReverseMovementInput {
  tenantId: string;
  userId: string;
  movementId: string;
  reason: string;
}

export async function reverseStockMovement(input: ReverseMovementInput): Promise<StockMovement> {
  if (!input.reason || input.reason.trim().length < 5) {
    throw new LedgerError('MOVEMENT_NOT_REVERSIBLE', 'Ters hareket (reversal) için en az 5 karakterlik açıklama gereklidir.');
  }

  // The checks, the reversal and its audit record share one transaction. Concurrent requests for one
  // movement queue on its row lock, so a later one sees the earlier reversal and is told so.
  return withTenantTransaction(input.tenantId, async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "StockMovement" WHERE id = ${input.movementId} AND "tenantId" = ${input.tenantId} FOR UPDATE
    `;

    // 1. Fetch Original Stock Movement with items
    const originalMovement = await tx.stockMovement.findFirst({
      where: { id: input.movementId, tenantId: input.tenantId },
      include: { items: true },
    });

    if (!originalMovement) {
      throw new LedgerError('MOVEMENT_NOT_REVERSIBLE', 'Ters çevrilecek stok hareketi bulunamadı.');
    }

    if (originalMovement.status !== MovementStatus.COMPLETED) {
      throw new LedgerError(
        'MOVEMENT_NOT_REVERSIBLE',
        `Yalnızca ${MOVEMENT_STATUS_LABELS.COMPLETED} durumundaki stok hareketleri ters çevrilebilir.`
      );
    }

    const refusal = reversalRefusal(originalMovement);
    if (refusal) {
      throw new LedgerError('MOVEMENT_NOT_REVERSIBLE', refusal, 409);
    }

    // 2. Check if already reversed
    const existingReversal = await tx.stockMovement.findFirst({
      where: { tenantId: input.tenantId, reversalOfMovementId: originalMovement.id },
    });

    if (existingReversal) {
      throw new LedgerError(
        'MOVEMENT_ALREADY_REVERSED',
        `Bu stok hareketi zaten '${existingReversal.movementNumber}' numaralı ters hareket ile iptal edilmiş.`,
        409
      );
    }

    // 3. Build Swapped Movement Command Items
    const reversedItems = originalMovement.items.map((item) => ({
      variantId: item.variantId,
      sourceLocationId: item.targetLocationId || undefined, // Swap target to source
      targetLocationId: item.sourceLocationId || undefined, // Swap source to target
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
    }));

    // 4. Generate Idempotency Key for Reversal
    const idempotencyKey = `REVERSAL-${originalMovement.id}-${Date.now()}`;

    // 5. Execute Reversal via Central Ledger Service
    const reversalMovement = await executeStockMovement(tx, {
      tenantId: input.tenantId,
      userId: input.userId,
      type: originalMovement.type,
      sourceWarehouseId: originalMovement.targetWarehouseId || undefined,
      targetWarehouseId: originalMovement.sourceWarehouseId || undefined,
      documentNo: `REV-${originalMovement.movementNumber}`,
      notes: `İPTAL (TERS KAYIT) NEDENİ: ${input.reason}`,
      idempotencyKey,
      referenceType: 'StockMovement',
      referenceId: originalMovement.id,
      isReversal: true,
      reversalOfMovementId: originalMovement.id,
      items: reversedItems,
    });

    // 6. Audit Log
    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'STOCK_MOVEMENT_REVERSE',
      entity: 'StockMovement',
      entityId: reversalMovement.id,
      details: {
        originalMovementNumber: originalMovement.movementNumber,
        reversalMovementNumber: reversalMovement.movementNumber,
        reason: input.reason,
      },
    }, tx);

    return reversalMovement;
  });
}

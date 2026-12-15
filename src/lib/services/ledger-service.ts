import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { LedgerError } from '@/lib/errors/ledger-errors';
import { MOVEMENT_LABELS } from '@/lib/movement-labels';
import { labelFor } from '@/lib/status-labels';
import { requireTenantRows } from '@/lib/tenant-references';
import { MovementType, MovementStatus, StockMovement } from '@prisma/client';
import crypto from 'crypto';

export interface StockMovementItemCommand {
  variantId: string;
  sourceLocationId?: string;
  targetLocationId?: string;
  quantity: number;
  unitPrice?: number | string;
}

export interface StockMovementCommand {
  tenantId: string;
  userId: string;
  type: MovementType;
  sourceWarehouseId?: string;
  targetWarehouseId?: string;
  documentNo?: string;
  notes?: string;
  idempotencyKey: string;
  referenceType?: string;
  referenceId?: string;
  saleId?: string;
  salesReturnId?: string;
  isReversal?: boolean;
  reversalOfMovementId?: string;
  items: StockMovementItemCommand[];
}

/**
 * Hash command payload to verify idempotency consistency
 */
function hashPayload(command: StockMovementCommand): string {
  const normalized = {
    tenantId: command.tenantId,
    type: command.type,
    sourceWarehouseId: command.sourceWarehouseId || '',
    targetWarehouseId: command.targetWarehouseId || '',
    items: command.items.map((i) => ({
      variantId: i.variantId,
      sourceLocationId: i.sourceLocationId || '',
      targetLocationId: i.targetLocationId || '',
      quantity: i.quantity,
    })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

/**
 * Internal execution logic wrapped inside PostgreSQL transaction
 */
async function executeStockMovementInternal(
  command: StockMovementCommand,
  existingTx?: any
): Promise<StockMovement> {
  if (!command.items || command.items.length === 0) {
    throw new LedgerError('INVALID_SOURCE_LOCATION', 'Stok hareketi en az bir kalem içermelidir.');
  }

  const payloadHash = hashPayload(command);

  const runner = async (tx: any) => {
    // 1. Idempotency Check
    const existingMovement = await tx.stockMovement.findFirst({
      where: { tenantId: command.tenantId, idempotencyKey: command.idempotencyKey },
      include: { items: true },
    });

    if (existingMovement) {
      const existingHash = existingMovement.payloadHash || '';
      if (existingHash && existingHash !== payloadHash) {
        throw new LedgerError(
          'IDEMPOTENCY_PAYLOAD_MISMATCH',
          'Aynı Idempotency Key farklı istek içeriği ile gönderilemez.',
          409
        );
      }
      return existingMovement;
    }

    // 2. Cross-Tenant & Location Validation
    for (const item of command.items) {
      if (item.quantity <= 0) {
        throw new LedgerError('INSUFFICIENT_STOCK', 'Stok hareket miktarı pozitif bir sayı olmalıdır.');
      }

      // Check variant ownership
      const variant = await tx.productVariant.findFirst({
        where: { id: item.variantId, tenantId: command.tenantId },
        include: { product: true },
      });
      if (!variant) {
        throw new LedgerError('CROSS_TENANT_REFERENCE', `Varyant (ID: ${item.variantId}) bu firmaya ait değil.`);
      }

      // Validate Movement Rules per MovementType
      if (command.type === MovementType.MAL_KABUL || command.type === MovementType.SATIS_IADE) {
        if (!item.targetLocationId) {
          throw new LedgerError('INVALID_TARGET_LOCATION', `${labelFor(MOVEMENT_LABELS, command.type)} işlemi için hedef lokasyon zorunludur.`);
        }
      }

      if (
        command.type === MovementType.SATIS ||
        command.type === MovementType.TEDARIKCI_IADE ||
        command.type === MovementType.HASARLI ||
        command.type === MovementType.KAYIP ||
        command.type === MovementType.FIRE
      ) {
        if (!item.sourceLocationId) {
          throw new LedgerError('INVALID_SOURCE_LOCATION', `${labelFor(MOVEMENT_LABELS, command.type)} işlemi için kaynak lokasyon zorunludur.`);
        }
      }

      if (command.type === MovementType.INTER_LOCATION_TRANSFER) {
        if (!item.sourceLocationId || !item.targetLocationId) {
          throw new LedgerError('INVALID_SOURCE_LOCATION', 'Lokasyonlar arası transferde kaynak ve hedef lokasyon zorunludur.');
        }
        if (item.sourceLocationId === item.targetLocationId) {
          throw new LedgerError('INVALID_TARGET_LOCATION', 'Kaynak lokasyon ve hedef lokasyon aynı olamaz.');
        }
      }
    }

    // Every location must belong to this tenant before any balance row is locked or changed.
    const locationIds = command.items.flatMap((i) => [i.sourceLocationId, i.targetLocationId]).filter(Boolean);
    const ownedLocations = await tx.location.findMany({
      where: { id: { in: locationIds }, tenantId: command.tenantId },
      select: { id: true },
    });
    const owned = new Set(ownedLocations.map((l: { id: string }) => l.id));
    for (const item of command.items) {
      if (item.sourceLocationId && !owned.has(item.sourceLocationId)) {
        throw new LedgerError('INVALID_SOURCE_LOCATION', 'Kaynak raf lokasyonu bulunamadı.');
      }
      if (item.targetLocationId && !owned.has(item.targetLocationId)) {
        throw new LedgerError('INVALID_TARGET_LOCATION', 'Hedef raf lokasyonu bulunamadı.');
      }
    }
    await requireTenantRows(tx, command.tenantId, 'warehouse', [command.sourceWarehouseId, command.targetWarehouseId]);

    // 3. Deterministic Row Locking: Sort keys by locationId ASC, variantId ASC to prevent deadlock
    const lockKeys: Array<{ locationId: string; variantId: string }> = [];
    for (const item of command.items) {
      if (item.sourceLocationId) {
        lockKeys.push({ locationId: item.sourceLocationId, variantId: item.variantId });
      }
      if (item.targetLocationId) {
        lockKeys.push({ locationId: item.targetLocationId, variantId: item.variantId });
      }
    }

    lockKeys.sort((a, b) => a.locationId.localeCompare(b.locationId) || a.variantId.localeCompare(b.variantId));

    // Lock rows deterministically using raw SQL
    for (const key of lockKeys) {
      await tx.$queryRaw`
        SELECT id FROM "StockBalance"
        WHERE "tenantId" = ${command.tenantId}
          AND "locationId" = ${key.locationId}
          AND "variantId" = ${key.variantId}
        FOR UPDATE
      `;
    }

    // 4. Generate Sequential Movement Number
    const count = await tx.stockMovement.count({
      where: { tenantId: command.tenantId },
    });
    const seqStr = String(count + 1).padStart(7, '0');
    const movementNumber = `MOV-${command.type}-${seqStr}`;

    // 5. Create StockMovement Record
    const movement = await tx.stockMovement.create({
      data: {
        tenantId: command.tenantId,
        movementNumber,
        type: command.type,
        status: MovementStatus.COMPLETED,
        sourceWarehouseId: command.sourceWarehouseId,
        targetWarehouseId: command.targetWarehouseId,
        documentNo: command.documentNo,
        notes: command.notes,
        idempotencyKey: command.idempotencyKey,
        payloadHash,
        saleId: command.saleId || null,
        salesReturnId: command.salesReturnId || null,
        isReversal: command.isReversal || false,
        reversalOfMovementId: command.reversalOfMovementId || null,
        createdById: command.userId,
      },
    });

    // 6. Process Stock Movement Items & StockBalance Mutations
    for (const item of command.items) {
      const variant = await tx.productVariant.findFirst({
        where: { id: item.variantId },
        include: { product: true },
      });

      const unitPrice = item.unitPrice !== undefined ? item.unitPrice : variant?.product?.salePrice || 0;
      const costPrice = variant?.costPrice || variant?.product?.purchasePrice || 0;
      const lineTotal = Number(unitPrice) * item.quantity;

      // Create StockMovementItem Snapshot
      await tx.stockMovementItem.create({
        data: {
          tenantId: command.tenantId,
          movementId: movement.id,
          variantId: item.variantId,
          sourceLocationId: item.sourceLocationId,
          targetLocationId: item.targetLocationId,
          quantity: item.quantity,
          unitPrice: unitPrice,
          costPrice: costPrice,
          currency: 'TRY',
          lineTotal: lineTotal,
        },
      });

      // Deduct Stock from Source Location (if applicable)
      if (item.sourceLocationId) {
        const sourceBalance = await tx.stockBalance.findUnique({
          where: {
            locationId_variantId: {
              locationId: item.sourceLocationId,
              variantId: item.variantId,
            },
          },
        });

        const currentQty = sourceBalance ? sourceBalance.quantity : 0;
        const reservedQty = sourceBalance ? sourceBalance.reservedQty : 0;
        const availableQty = currentQty - reservedQty;

        if (availableQty < item.quantity) {
          throw new LedgerError(
            'INSUFFICIENT_STOCK',
            `Yetersiz stok! Mevcut kullanılabilir: ${availableQty}, Talep edilen: ${item.quantity}.`
          );
        }

        await tx.stockBalance.update({
          where: { id: sourceBalance!.id },
          data: {
            quantity: { decrement: item.quantity },
            version: { increment: 1 },
          },
        });
      }

      // Add Stock to Target Location (if applicable)
      if (item.targetLocationId) {
        await tx.stockBalance.upsert({
          where: {
            locationId_variantId: {
              locationId: item.targetLocationId,
              variantId: item.variantId,
            },
          },
          create: {
            tenantId: command.tenantId,
            locationId: item.targetLocationId,
            variantId: item.variantId,
            quantity: item.quantity,
          },
          update: {
            quantity: { increment: item.quantity },
            version: { increment: 1 },
          },
        });
      }
    }

    // 7. Audit Log
    await createAuditLog({
      tenantId: command.tenantId,
      userId: command.userId,
      action: 'STOCK_MOVEMENT_EXECUTE',
      entity: 'StockMovement',
      entityId: movement.id,
      details: {
        movementNumber: movement.movementNumber,
        type: movement.type,
        itemCount: command.items.length,
      },
    }, tx);

    return movement;
  };

  if (existingTx) {
    return await runner(existingTx);
  }

  return withTenantTransaction(command.tenantId, runner);
}

/**
 * Execute Stock Movement with Automatic Deadlock Retry (Exponential Backoff)
 */
export async function executeStockMovement(
  txOrCommand: any,
  commandOrMaxRetries?: any,
  maxRetries = 3
): Promise<StockMovement> {
  let existingTx: any = null;
  let command: StockMovementCommand;
  let retries = maxRetries;

  if (txOrCommand && typeof txOrCommand === 'object' && 'items' in txOrCommand && Array.isArray(txOrCommand.items)) {
    command = txOrCommand;
    if (typeof commandOrMaxRetries === 'number') {
      retries = commandOrMaxRetries;
    }
  } else {
    existingTx = txOrCommand;
    command = commandOrMaxRetries;
  }

  let attempt = 0;
  while (attempt < retries) {
    try {
      return await executeStockMovementInternal(command, existingTx);
    } catch (error: any) {
      // Check PostgreSQL Deadlock (40P01) or Serialization Failure (40001)
      const isDeadlock =
        error.code === '40P01' ||
        error.code === '40001' ||
        (error.message && error.message.includes('deadlock'));

      if (isDeadlock && attempt < retries - 1) {
        attempt++;
        const backoffMs = Math.pow(2, attempt) * 100 + Math.random() * 50;
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }

      if (isDeadlock) {
        throw new LedgerError(
          'DEADLOCK_RETRY_EXHAUSTED',
          'Eşzamanlı işlem çakışması nedeniyle stok hareketi tamamlanamadı. Lütfen tekrar deneyin.'
        );
      }

      throw error;
    }
  }
  throw new LedgerError('DEADLOCK_RETRY_EXHAUSTED', 'Stok hareketi zaman aşımına uğradı.');
}

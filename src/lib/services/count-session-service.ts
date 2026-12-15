import { prisma, withTenantTransaction } from '@/lib/prisma';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { createAuditLog } from '@/lib/audit';
import { LedgerError } from '@/lib/errors/ledger-errors';
import { CountStatus, MovementType, StockMovement } from '@prisma/client';

export interface StartCountInput {
  tenantId: string;
  userId: string;
  warehouseId: string;
  notes?: string;
  isBlindCount?: boolean;
}

export interface CompleteCountInput {
  tenantId: string;
  userId: string;
  sessionId: string;
}

export interface ApproveCountInput {
  tenantId: string;
  userId: string;
  sessionId: string;
}

export async function startCountSession(input: StartCountInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const warehouse = await tx.warehouse.findFirst({
      where: { id: input.warehouseId, tenantId: input.tenantId },
    });

    if (!warehouse) {
      throw new LedgerError('INVALID_SOURCE_LOCATION', 'Depo bulunamadı veya yetkisiz tenant.');
    }

    const count = await tx.countSession.count({ where: { tenantId: input.tenantId } });
    const seqStr = String(count + 1).padStart(6, '0');
    const sessionNumber = `CNT-${seqStr}`;

    const session = await tx.countSession.create({
      data: {
        tenantId: input.tenantId,
        sessionNumber,
        warehouseId: input.warehouseId,
        createdById: input.userId,
        status: CountStatus.IN_PROGRESS,
        isBlindCount: input.isBlindCount ?? true,
        notes: input.notes,
      },
    });

    // Snapshot expected quantities across all variant stock balances in warehouse
    const balances = await tx.stockBalance.findMany({
      where: {
        tenantId: input.tenantId,
        location: { warehouseId: input.warehouseId },
      },
    });

    for (const b of balances) {
      await tx.countItem.create({
        data: {
          tenantId: input.tenantId,
          sessionId: session.id,
          variantId: b.variantId,
          locationId: b.locationId,
          expectedQuantity: b.quantity,
          countedQuantity: 0,
          difference: 0 - b.quantity,
        },
      });
    }

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'COUNT_SESSION_START',
      entity: 'CountSession',
      entityId: session.id,
      details: { sessionNumber: session.sessionNumber, warehouseId: input.warehouseId },
    }, tx);

    return session;
  });
}

export interface RecordCountInput {
  tenantId: string;
  userId: string;
  sessionId: string;
  items: Array<{ id: string; countedQuantity: number }>;
}

export async function recordCountedQuantities(input: RecordCountInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const session = await tx.countSession.findFirst({
      where: { id: input.sessionId, tenantId: input.tenantId, status: CountStatus.IN_PROGRESS },
    });
    if (!session) {
      throw new LedgerError('COUNT_ALREADY_APPROVED', 'Yalnızca devam eden sayıma miktar girilebilir.');
    }

    for (const entry of input.items) {
      if (!Number.isInteger(entry.countedQuantity) || entry.countedQuantity < 0) {
        throw new LedgerError('INSUFFICIENT_STOCK', 'Sayılan miktar 0 veya pozitif tam sayı olmalıdır.');
      }
      const item = await tx.countItem.findFirst({
        where: { id: entry.id, sessionId: session.id, tenantId: input.tenantId },
      });
      if (!item) {
        throw new LedgerError('CROSS_TENANT_REFERENCE', 'Sayım satırı bu oturuma ait değil.');
      }
      await tx.countItem.update({
        where: { id: item.id },
        data: {
          countedQuantity: entry.countedQuantity,
          difference: entry.countedQuantity - item.expectedQuantity,
          scannedByUserId: input.userId,
        },
      });
    }
  });
}

export async function completeCountSession(input: CompleteCountInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const session = await tx.countSession.findFirst({
      where: { id: input.sessionId, tenantId: input.tenantId },
    });

    if (!session) {
      throw new LedgerError('COUNT_ALREADY_APPROVED', 'Sayım oturumu bulunamadı.');
    }

    if (session.status !== CountStatus.IN_PROGRESS) {
      throw new LedgerError('COUNT_ALREADY_APPROVED', 'Yalnızca DEVAM EDEN sayım oturumları tamamlanabilir.');
    }

    // An untouched line still holds 0, so approving it would write the whole shelf off.
    const uncounted = await tx.countItem.count({
      where: { sessionId: session.id, tenantId: input.tenantId, scannedByUserId: null },
    });
    if (uncounted > 0) {
      throw new LedgerError('COUNT_ALREADY_APPROVED', `${uncounted} satır henüz sayılmadı. Boş rafa 0 girin.`);
    }

    const updated = await tx.countSession.update({
      where: { id: session.id },
      data: { status: CountStatus.WAITING_APPROVAL },
    });

    return updated;
  });
}

export async function approveCountSession(input: ApproveCountInput): Promise<StockMovement | null> {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // Claimed before anything is written: a second approval of the same count blocks on this row until the first
    // commits, then matches no row, so only one of them writes the correction.
    const claimed = await tx.countSession.updateMany({
      where: { id: input.sessionId, tenantId: input.tenantId, status: CountStatus.WAITING_APPROVAL },
      data: {
        status: CountStatus.APPROVED,
        approvedById: input.userId,
        approvedAt: new Date(),
      },
    });

    const session = await tx.countSession.findFirst({
      where: { id: input.sessionId, tenantId: input.tenantId },
      include: {
        items: {
          include: {
            variant: { include: { product: true } },
          },
        },
      },
    });

    if (!session) {
      throw new LedgerError('COUNT_ALREADY_APPROVED', 'Sayım oturumu bulunamadı.');
    }

    if (claimed.count === 0) {
      if (session.status === CountStatus.APPROVED) {
        throw new LedgerError('COUNT_ALREADY_APPROVED', 'Bu sayım oturumu zaten onaylanmış.', 409);
      }
      if (session.status === CountStatus.IN_PROGRESS) {
        throw new LedgerError('COUNT_ALREADY_APPROVED', 'Sayım tamamlanmadan onaylanamaz.');
      }
      throw new LedgerError('COUNT_ALREADY_APPROVED', 'Sayım oturumu onaya uygun durumda değil.');
    }

    // Build diff items needing SAYIM_DUZELTME ledger adjustments
    const adjustmentItems = [];

    for (const item of session.items) {
      const diff = item.countedQuantity - item.expectedQuantity;
      if (diff !== 0) {
        if (diff > 0) {
          // Positive diff -> Add stock to target location
          adjustmentItems.push({
            variantId: item.variantId,
            targetLocationId: item.locationId || undefined,
            quantity: diff,
          });
        } else {
          // Negative diff -> Deduct stock from source location
          adjustmentItems.push({
            variantId: item.variantId,
            sourceLocationId: item.locationId || undefined,
            quantity: Math.abs(diff),
          });
        }
      }
    }

    let movement: StockMovement | null = null;

    if (adjustmentItems.length > 0) {
      // In the approval's own transaction, so the correction and the approved state are written together or not at all.
      movement = await executeStockMovement(tx, {
        tenantId: input.tenantId,
        userId: input.userId,
        type: MovementType.SAYIM_DUZELTME,
        sourceWarehouseId: session.warehouseId,
        targetWarehouseId: session.warehouseId,
        documentNo: session.sessionNumber,
        notes: `SAYIM ONAY DUZELTMESI: ${session.sessionNumber}`,
        // Fixed per count, so the ledger never books a second correction for the same count.
        idempotencyKey: `COUNT-APPROVE-${session.id}`,
        referenceType: 'CountSession',
        referenceId: session.id,
        items: adjustmentItems,
      });
    }

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'COUNT_SESSION_APPROVE',
      entity: 'CountSession',
      entityId: session.id,
      details: {
        sessionNumber: session.sessionNumber,
        movementNumber: movement?.movementNumber || 'DEGISIKLIK_YOK',
      },
    }, tx);

    return movement;
  });
}

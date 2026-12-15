import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { DraftType, DraftStatus } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';

export interface CreateDraftInput {
  tenantId: string;
  userId: string;
  type: DraftType;
  branchId?: string;
  warehouseId?: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface AddScanInput {
  tenantId: string;
  userId: string;
  draftId: string;
  barcode: string;
  locationId?: string;
}

export async function createOperationDraft(input: CreateDraftInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // Neither column has a foreign key, but finalizing moves stock in the draft's warehouse.
    await requireTenantRows(tx, input.tenantId, 'branch', input.branchId);
    await requireTenantRows(tx, input.tenantId, 'warehouse', input.warehouseId);

    // Generate sequential draft number: DRAFT-RECEIPT-0001
    const count = await tx.operationDraft.count({
      where: { tenantId: input.tenantId, type: input.type },
    });

    const seqStr = String(count + 1).padStart(6, '0');
    const draftNumber = `DRF-${input.type}-${seqStr}`;

    const draft = await tx.operationDraft.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        type: input.type,
        status: DraftStatus.LOCAL_DRAFT,
        draftNumber,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey || `IDEM-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'DRAFT_CREATE',
      entity: 'OperationDraft',
      entityId: draft.id,
      details: { draftNumber: draft.draftNumber, type: draft.type },
    });

    return draft;
  });
}

export async function addScanEventToDraft(input: AddScanInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const draft = await tx.operationDraft.findFirst({
      where: { id: input.draftId, tenantId: input.tenantId },
    });

    if (!draft) {
      throw new AppError('Taslak bulunamadı veya yetkisiz tenant erişimi.');
    }
    await requireTenantRows(tx, input.tenantId, 'location', input.locationId);

    // Find Barcode and ProductVariant
    const barcodeRecord = await tx.barcode.findFirst({
      where: { tenantId: input.tenantId, code: input.barcode.trim() },
    });

    const variantId = barcodeRecord?.variantId || null;
    const locationId = input.locationId || null;

    // Create timestamped scan event
    const scanEvent = await tx.draftScanEvent.create({
      data: {
        draftId: draft.id,
        tenantId: input.tenantId,
        userId: input.userId,
        barcode: input.barcode.trim(),
        variantId,
        locationId,
        isReversed: false,
      },
    });

    // Update or insert OperationDraftItem
    if (variantId) {
      const existingItem = await tx.operationDraftItem.findFirst({
        where: {
          draftId: draft.id,
          variantId,
          locationId,
        },
      });

      if (existingItem) {
        await tx.operationDraftItem.update({
          where: { id: existingItem.id },
          data: { quantity: { increment: 1 } },
        });
      } else {
        await tx.operationDraftItem.create({
          data: {
            draftId: draft.id,
            tenantId: input.tenantId,
            variantId,
            locationId,
            quantity: 1,
          },
        });
      }
    }

    return scanEvent;
  });
}

export async function undoLastScanEvent(tenantId: string, userId: string, draftId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    // Find last unreversed scan event
    const lastScan = await tx.draftScanEvent.findFirst({
      where: { draftId, tenantId, isReversed: false },
      orderBy: { scannedAt: 'desc' },
    });

    if (!lastScan) {
      throw new AppError('Geri alınacak okutma kaydı bulunamadı.');
    }

    // Mark scan event as reversed
    const updatedScan = await tx.draftScanEvent.update({
      where: { id: lastScan.id },
      data: {
        isReversed: true,
        reversedAt: new Date(),
        reversedById: userId,
      },
    });

    // Decrement item quantity
    if (lastScan.variantId) {
      // The draft keeps one line per product and shelf; the piece comes off the shelf it was scanned on.
      const item = await tx.operationDraftItem.findFirst({
        where: { draftId, variantId: lastScan.variantId, locationId: lastScan.locationId },
      });

      if (!item) {
        // Only a scan made before scans recorded their shelf, of a product scanned on two or more
        // shelves, has no line here; taking the piece off another shelf would put stock on the wrong one.
        throw new AppError('Son okutmanın hangi rafta yapıldığı bilinmiyor, geri alınamadı. Taslağı silip yeniden okutun.');
      }

      if (item.quantity <= 1) {
        await tx.operationDraftItem.delete({ where: { id: item.id } });
      } else {
        await tx.operationDraftItem.update({
          where: { id: item.id },
          data: { quantity: item.quantity - 1 },
        });
      }
    }

    return updatedScan;
  });
}

export async function getDraftDetails(tenantId: string, draftId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    return tx.operationDraft.findFirst({
      where: { id: draftId, tenantId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: true,
                barcodes: true,
              },
            },
          },
        },
        scanEvents: {
          orderBy: { scannedAt: 'desc' },
        },
      },
    });
  });
}

const CLOSED_STATUSES = [DraftStatus.SYNCED, DraftStatus.CANCELLED];

export async function listOpenDrafts(tenantId: string, userId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    return tx.operationDraft.findMany({
      // The count screen opens a draft on every visit; only drafts holding a scan are work to send.
      where: { tenantId, userId, status: { notIn: CLOSED_STATUSES }, scanEvents: { some: { isReversed: false } } },
      include: { items: { select: { quantity: true } } },
      orderBy: { createdAt: 'desc' },
    });
  });
}

export async function cancelDraft(tenantId: string, userId: string, draftId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    const { count } = await tx.operationDraft.updateMany({
      where: { id: draftId, tenantId, userId, status: { notIn: CLOSED_STATUSES } },
      data: { status: DraftStatus.CANCELLED },
    });
    if (count === 0) {
      throw new AppError('Silinecek açık taslak bulunamadı.');
    }
    await createAuditLog({
      tenantId,
      userId,
      action: 'DRAFT_CANCEL',
      entity: 'OperationDraft',
      entityId: draftId,
      details: {},
    }, tx);
  });
}

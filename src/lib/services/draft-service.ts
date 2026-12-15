import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { CountStatus, DraftType, DraftStatus, Prisma } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';
import { resolveShelf, resolveVariant } from '@/lib/services/scan-resolver';

export interface CreateDraftInput {
  tenantId: string;
  userId: string;
  type: DraftType;
  branchId?: string;
  warehouseId?: string;
  notes?: string;
  idempotencyKey?: string;
  /** Count drafts only: the count session and the shelf (code or barcode) whose scans the draft holds. */
  countSessionId?: string;
  shelf?: string;
}

export interface AddScanInput {
  tenantId: string;
  userId: string;
  draftId: string;
  barcode: string;
  locationId?: string;
}

const CLOSED_STATUSES: DraftStatus[] = [DraftStatus.SYNCED, DraftStatus.CANCELLED];

const COUNT_DRAFT_INCLUDE = {
  countSession: { select: { id: true, sessionNumber: true, status: true } },
  location: { select: { id: true, code: true } },
} satisfies Prisma.OperationDraftInclude;

/**
 * Opens the count draft of one shelf in a running count session, or returns the one this person
 * already has open there, so scans made before a reload are kept rather than split across drafts.
 */
async function openCountDraft(tx: Prisma.TransactionClient, input: CreateDraftInput) {
  if (!input.countSessionId || !input.shelf) {
    throw new AppError('Sayım taslağı bir sayım oturumu ve raf seçilerek açılır.');
  }
  const session = await tx.countSession.findFirst({
    where: { id: input.countSessionId, tenantId: input.tenantId },
  });
  if (!session) throw new AppError('Sayım oturumu bulunamadı.', 404);
  if (session.status !== CountStatus.IN_PROGRESS) {
    throw new AppError(`${session.sessionNumber} sayımı devam etmiyor; okutma yapılamaz.`);
  }
  const shelf = await resolveShelf(tx, input.tenantId, input.shelf, session.warehouseId);

  const open = await tx.operationDraft.findFirst({
    where: {
      tenantId: input.tenantId,
      userId: input.userId,
      type: DraftType.COUNT,
      countSessionId: session.id,
      locationId: shelf.id,
      status: { notIn: CLOSED_STATUSES },
    },
    include: COUNT_DRAFT_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
  return { session, shelf, open };
}

export async function createOperationDraft(input: CreateDraftInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // Neither column has a foreign key, but finalizing moves stock in the draft's warehouse.
    await requireTenantRows(tx, input.tenantId, 'branch', input.branchId);
    await requireTenantRows(tx, input.tenantId, 'warehouse', input.warehouseId);

    const counting = input.type === DraftType.COUNT ? await openCountDraft(tx, input) : null;
    if (counting?.open) return counting.open;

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
        warehouseId: counting ? counting.session.warehouseId : input.warehouseId,
        countSessionId: counting?.session.id,
        locationId: counting?.shelf.id,
        notes: input.notes,
        idempotencyKey: input.idempotencyKey || `IDEM-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      },
      include: COUNT_DRAFT_INCLUDE,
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
    if (CLOSED_STATUSES.includes(draft.status)) {
      throw new AppError('Bu taslak kapanmış; okutma eklenemez.');
    }
    await requireTenantRows(tx, input.tenantId, 'location', input.locationId);

    let variantId: string | null;
    if (draft.type === DraftType.COUNT) {
      // A count line needs a product: an unknown barcode is refused here rather than counted as nothing.
      variantId = (await resolveVariant(tx, input.tenantId, input.barcode)).id;
    } else {
      const barcodeRecord = await tx.barcode.findFirst({
        where: { tenantId: input.tenantId, code: input.barcode.trim() },
      });
      variantId = barcodeRecord?.variantId || null;
    }
    // A count draft belongs to one shelf, whatever shelf the request names.
    const locationId = draft.locationId ?? input.locationId ?? null;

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
    const draft = await tx.operationDraft.findFirst({ where: { id: draftId, tenantId } });
    if (!draft) {
      throw new AppError('Taslak bulunamadı.', 404);
    }
    if (CLOSED_STATUSES.includes(draft.status)) {
      throw new AppError('Bu taslak kapanmış; okutma geri alınamaz.');
    }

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
        ...COUNT_DRAFT_INCLUDE,
      },
    });
  });
}

export async function listOpenDrafts(tenantId: string, userId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    return tx.operationDraft.findMany({
      // The count screen opens a draft as soon as a shelf is chosen; only drafts holding a scan are work to send.
      where: { tenantId, userId, status: { notIn: CLOSED_STATUSES }, scanEvents: { some: { isReversed: false } } },
      include: { items: { select: { quantity: true } }, ...COUNT_DRAFT_INCLUDE },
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
